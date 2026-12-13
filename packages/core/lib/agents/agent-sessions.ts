import { randomUUID } from "node:crypto";
import type {
	AgentEvent,
	PromptAttachment,
	QuestionAnswer,
	QueuedPrompt,
	SessionEvent,
} from "@yaa/contracts/agent-events";
import { errorMessage } from "@yaa/contracts/errors";
import type { Logger } from "@yaa/contracts/log";
import {
	applyPermissionMode,
	type PermissionMode,
	type PermissionModeMapping,
	pickedPermissionMode,
	withUnknownValues,
} from "@yaa/contracts/permission-modes";
import type { Worktree } from "@yaa/contracts/projects";
import type { SwitchedOff } from "@yaa/contracts/providers";
import type { ToolSession } from "../agent-tools/tool-server.ts";
import type { ToolContext } from "../agent-tools/yaa-tools.ts";
import { chatEvent } from "../state/chat-event.ts";
import type { StateEvent } from "../state/reduce-state.ts";
import type { ChatStore, StoredChat } from "../storage/chat-store.ts";
import type { ChatWork } from "../usage/usage-recorder.ts";
import { type AcpSession, openAcpSession } from "./acp-session.ts";
import type { SessionOpening } from "./agent-context.ts";
import type { AgentLaunch } from "./agent-launch.ts";
import type { AgentProcess, StartAgent } from "./agent-process.ts";
import type { ModelOption } from "./match-model.ts";
import { createPromptQueue } from "./prompt-queue.ts";
import {
	type ConfigOptionLike,
	resolveEffortOption,
	type ThinkingIntent,
} from "./resolve-effort.ts";
import {
	gone,
	turnUnderWay,
	WORK_EVENTS,
	workUnderWay,
} from "./work-under-way.ts";

export type StartConfig = {
	model?: string | undefined;
	modelLabel?: string | undefined;
	effort?: string | undefined;
	thinkingIntent?: ThinkingIntent | undefined;
	effortExplicit?: boolean | undefined;
};

export type SessionInfo = {
	provider: string;
	model?: string | undefined;
	modelLabel?: string | undefined;
	effort?: string | undefined;
	models: readonly ModelOption[];
	configOptions: readonly ConfigOptionLike[];
	promptCount: number;
};

export type AgentSessionsOptions = {
	// What a session of the provider's agent in the worktree opens with.
	context(worktree: string, provider: string): SessionOpening;
	// How to start a provider's agent in a folder, from its plugin, with what
	// is switched off.
	launch(provider: string, cwd: string, off: SwitchedOff): Promise<AgentLaunch>;
	// Access to yaa's tools for one session of an agent.
	// Undefined where yaa's tools cannot be reached, such as an SSH host
	// without Node.js: the session then runs without them.
	openTools(context: ToolContext): Promise<ToolSession | undefined>;
	// How the provider applies permission modes, if it does.
	permissionModes(provider: string): PermissionModeMapping | undefined;
	// A listed worktree, where its agents start; throws for one that is gone.
	worktree(id: string): Pick<Worktree, "path" | "index" | "permissionMode">;
	// The mode of a worktree without one of its own.
	// The permission mode in use at the worktree, for a chat that has none.
	defaultPermissionMode(worktree: string): PermissionMode;
	// Keeps a mode the user picked in a chat of the worktree.
	savePermissionMode(worktree: string, mode: PermissionMode): void;
	store: ChatStore;
	// Folds in, and logs, the events the worktree's state is derived from.
	record(event: StateEvent): void;
	// Whether the chat has a reply nobody has seen.
	unread(chat: string): boolean;
	// A chat has another event, which may end work whose usage is recorded.
	// The events are the chat's own list: read them before returning.
	worked(work: ChatWork): void;
	log: Logger;
	// For the lines agents write to stderr.
	agentLog: Logger;
	emit(event: SessionEvent): void;
	// A worktree has another active chat.
	activated(worktree: string, sessionId: string): void;
	// Stamps each event; epoch milliseconds.
	now?: () => number;
	// Starts an agent process in a worktree's folder; tests pass an
	// in-process agent here.
	start: StartAgent;
};

type Opened = { acp: AcpSession; agent: AgentProcess };

// The agent a chat runs on, once it is started: `opened` is there once its
// session is open.
type Connection = { ready: Promise<AcpSession>; opened?: Opened };

type Chat = {
	worktree: string;
	provider: string;
	// The agent's id for the session, set once it first opened.
	agentSession: string;
	events: AgentEvent[];
	// Undefined while no agent runs for it: after a restart, or once its
	// agent has exited.
	connection?: Connection;
};

// The chats core holds, each with every event it has sent, so a client that
// connects later reads the history (the renderer keeps no business state,
// see docs/spec/00-overview.md). Chats and their events are stored, so they
// come back after a restart without their agents, which start again when a
// chat next needs one and resume its session
// (docs/spec/11-platform-services.md).
export const createAgentSessions = ({
	context,
	launch,
	openTools,
	permissionModes,
	worktree: listed,
	defaultPermissionMode,
	savePermissionMode,
	store,
	record,
	unread,
	worked,
	log,
	agentLog,
	emit,
	activated,
	now = Date.now,
	start: startProcess,
}: AgentSessionsOptions) => {
	const chats = new Map<string, Chat>();
	// The worktree of every agent still wanted and running, those of sessions
	// being opened included.
	const agents = new Map<AgentProcess, string>();
	// How many panels show each chat to the user, window in front.
	const viewers = new Map<string, number>();
	const queues = new Map<string, ReturnType<typeof createPromptQueue>>();
	// The worktrees in use when `keep` was last told; none before.
	let inUseBefore: ReadonlySet<string> = new Set();

	const deliver = (
		id: string,
		chat: Chat,
		seq: number,
		event: AgentEvent & { at: number },
	) => {
		store.append(id, event);
		const changed = chatEvent(
			{ worktree: chat.worktree, chat: id },
			chat.events,
			(viewers.get(id) ?? 0) > 0,
		);
		if (changed !== undefined) record(changed);
		worked({
			worktree: chat.worktree,
			chat: id,
			provider: chat.provider,
			agentSession: chat.agentSession,
			events: chat.events,
			end: event.at,
		});
		emit({
			sessionId: id,
			worktree: chat.worktree,
			provider: chat.provider,
			seq,
			event,
		});
	};

	// Sends and logs the chat's next event while `chats` holds it: not yet while
	// its initial session opens and configures (delivered once saved), and no
	// longer once forgotten with its worktree.
	const push = (id: string, chat: Chat, unstamped: AgentEvent) => {
		const at = now();
		const queue = queues.get(id);
		const event = {
			...unstamped,
			...(unstamped.type === "prompt" && queue?.current?.review !== undefined
				? { review: queue.current.review }
				: {}),
			...(unstamped.type === "prompt" && queue?.current?.workflow !== undefined
				? { workflow: queue.current.workflow }
				: {}),
			at,
		};
		if (event.type === "prompt" && !event.steered) queue?.started();
		const seq = chat.events.length;
		chat.events.push(event);
		if (chats.get(id) === chat) deliver(id, chat, seq, event);
		if (event.type === "turn.end")
			void queue?.ended(event.stopReason !== "cancelled");
		else if (event.type === "error" || event.type === "interrupted")
			void queue?.ended(false);
	};

	// A stored chat, whose events are read when something first needs them, so
	// starting does not wait for the whole history.
	const restore = ({ id, ...stored }: StoredChat): Chat => {
		let events: AgentEvent[] | undefined;
		return {
			...stored,
			get events() {
				events ??= store.events(id);
				return events;
			},
		};
	};

	// What yaa was doing in a chat when it last closed is over. No client is
	// connected yet, and the event log's restart says the same for the
	// worktree's state (docs/decisions/0028-worktree-state-sources.md).
	for (const stored of store.all()) {
		const { id, worktree, provider, agentSession } = stored;
		const last = WORK_EVENTS.flatMap((types) => store.last(id, types) ?? []);
		const interrupted = workUnderWay(last);
		const over: AgentEvent[] = [
			...(interrupted ? [{ type: "interrupted" as const }] : []),
			...gone(last),
		];
		// Work cut off like this ran until the last that was heard of it, not
		// until now.
		const heard = interrupted ? store.events(id) : [];
		for (const event of over) {
			store.append(id, { ...event, at: now() });
		}
		const end = heard.at(-1)?.at;
		if (end !== undefined) {
			worked({
				worktree,
				chat: id,
				provider,
				agentSession,
				events: [...heard, { type: "interrupted" }],
				end,
			});
		}
		chats.set(id, restore(stored));
	}

	const found = (id: string): Chat => {
		const chat = chats.get(id);
		if (chat === undefined) throw new Error(`No session ${id}`);
		return chat;
	};

	const promptQueue = (id: string) => {
		const existing = queues.get(id);
		if (existing !== undefined) return existing;
		const chat = found(id);
		const queue = createPromptQueue({
			initial:
				chat.events.findLast((event) => event.type === "queue")?.messages ?? [],
			running: turnUnderWay(chat.events),
			async send(message, steer) {
				const acp = await session(id);
				if (!steer || !(await acp.steer(message.text, message.attachments))) {
					acp.prompt(message.text, message.attachments);
				}
			},
			changed: (messages) => push(id, chat, { type: "queue", messages }),
			failed: (error) => {
				log
					.forWorktree(chat.worktree)
					.error("sending an agent message", { error });
				push(id, chat, { type: "queue.error", message: errorMessage(error) });
			},
		});
		queues.set(id, queue);
		return queue;
	};

	const stop = (agent: AgentProcess) => {
		agents.delete(agent);
		agent.stop();
	};

	// The options the chat's agent reported last.
	const lastOptions = (chat: Chat) =>
		chat.events.findLast((event) => event.type === "config")?.options ?? [];

	// Puts the chat's agent in its worktree's permission mode
	// (docs/spec/11-platform-services.md).
	const applyMode = async (chat: Chat, acp: AcpSession) => {
		const mapping = permissionModes(chat.provider);
		if (mapping === undefined) return;
		const mode =
			listed(chat.worktree).permissionMode ??
			defaultPermissionMode(chat.worktree);
		// A resumed agent that reports no options may have reset the mode, so
		// the options the chat kept last run only say what it offers.
		const applied = applyPermissionMode(
			mapping,
			mode,
			acp.options() ?? withUnknownValues(lastOptions(chat)),
		);
		if (applied.action === "set") {
			await acp.setConfig(mapping.option, applied.value);
		} else if (applied.action === "missing") {
			log
				.forWorktree(chat.worktree)
				.warn("the agent offers no value for the permission mode", {
					provider: chat.provider,
					mode,
				});
		}
	};

	// Starts the chat's agent in its worktree and opens a session on it, or
	// resumes the agent's session `resume`, in the worktree's permission mode.
	const open = async (
		id: string,
		chat: Chat,
		emitEvent: (event: AgentEvent) => void,
		resume?: string,
	) => {
		const { worktree, provider } = chat;
		const { tools, off, loaded } = context(worktree, provider);
		// Awaited once the session is open, which fails the start if discovery
		// did. A start that fails before then says its own reason.
		loaded.catch(() => undefined);
		const how = await launch(provider, listed(worktree).path, await off);
		// Read again: the worktree may have been finished meanwhile.
		const { path, index } = listed(worktree);
		const mapping = permissionModes(provider);
		const clientBypass = mapping?.clientBypass
			? {
					option: mapping.option,
					underlying: mapping.values.risky ?? mapping.values.ask,
				}
			: undefined;
		const agent = startProcess({
			launch: {
				...how,
				env: { ...how.env, YAA_WORKTREE_INDEX: String(index) },
			},
			cwd: path,
			log: agentLog.forWorktree(worktree),
		});
		agents.set(agent, worktree);
		const access = tools
			? await openTools({ worktree, sessionId: id })
			: undefined;
		void agent.exited.then(() => {
			agents.delete(agent);
			access?.close();
		});
		try {
			const acp = await openAcpSession({
				agent,
				cwd: path,
				...(resume === undefined ? {} : { resume }),
				meta: how.sessionMeta,
				mcpServers: access === undefined ? [] : [access.server],
				clientBypass,
				log: log.forWorktree(worktree),
				emit: emitEvent,
			});
			if (!agents.has(agent)) {
				acp.close();
				throw new Error("The worktree was closed while its agent started");
			}
			const found = await applyMode(chat, acp)
				.then(() => loaded)
				.catch((error: unknown) => {
					acp.close();
					throw error;
				});
			if (found !== undefined) emitEvent({ type: "context", ...found });
			return { acp, agent };
		} catch (error) {
			stop(agent);
			throw error;
		}
	};

	// The chat's connection is the one `ready` belongs to until its agent
	// exits, so the next need starts the agent again.
	const connect = (chat: Chat, ready: Promise<Opened>) => {
		const connection: Connection = {
			ready: ready.then((opened) => {
				connection.opened = opened;
				void opened.agent.exited.then(() => {
					if (chat.connection === connection) delete chat.connection;
				});
				return opened.acp;
			}),
		};
		chat.connection = connection;
		connection.ready.catch(() => {
			if (chat.connection === connection) delete chat.connection;
		});
		return connection.ready;
	};

	// Ends the chat's agent, so the next need starts one again.
	const disconnect = (id: string, chat: Chat) => {
		for (const event of gone(chat.events)) push(id, chat, event);
		const { connection } = chat;
		if (connection === undefined) return;
		delete chat.connection;
		// Closing answers what still waits on the user as cancelled.
		if (connection.opened !== undefined) {
			connection.opened.acp.close();
			stop(connection.opened.agent);
		}
		if (turnUnderWay(chat.events)) push(id, chat, { type: "interrupted" });
	};

	// The chat's open session, resuming it first when no agent runs for it. An
	// agent keeps no session that never had a prompt
	// (docs/decisions/0014-acp-coverage.md), so such a chat gets a new one.
	const session = (id: string): Promise<AcpSession> => {
		const chat = found(id);
		if (chat.connection !== undefined) return chat.connection.ready;
		push(id, chat, { type: "resuming" });
		const prompted = chat.events.some(({ type }) => type === "prompt");
		const ready = open(
			id,
			chat,
			(event) => push(id, chat, event),
			prompted ? chat.agentSession : undefined,
		);
		return connect(chat, ready).then(
			(acp) => {
				if (acp.id !== chat.agentSession) {
					chat.agentSession = acp.id;
					store.setAgentSession(id, acp.id);
				}
				log
					.forWorktree(chat.worktree)
					.info("agent session resumed", { sessionId: id });
				return acp;
			},
			(error: unknown) => {
				// A chat forgotten meanwhile, with its worktree, keeps no events.
				if (chats.get(id) === chat) {
					push(id, chat, { type: "error", message: errorMessage(error) });
				}
				throw error;
			},
		);
	};

	// The chat's session as it is now, for what only an open one can answer.
	const opened = (id: string): AcpSession => {
		const acp = found(id).connection?.opened?.acp;
		if (acp === undefined) throw new Error("The chat's agent is not running");
		return acp;
	};

	const activate = (id: string) => {
		const { worktree } = found(id);
		store.activate(worktree, id);
		activated(worktree, id);
	};

	// A panel starts or stops showing the chat to the user. Seeing the chat
	// reads its unread reply. A panel that closes with its worktree stops
	// showing a chat that is already forgotten.
	const view = (id: string, viewing: boolean) => {
		const chat = chats.get(id);
		if (chat === undefined) return;
		const { worktree } = chat;
		const count = Math.max(0, (viewers.get(id) ?? 0) + (viewing ? 1 : -1));
		viewers.set(id, count);
		if (viewing && unread(id)) {
			record({ type: "chat.viewed", worktree, chat: id });
		}
	};

	const sessionInfoOf = (chat: Chat): SessionInfo => {
		const configOptions = lastOptions(chat);
		const modelOption = configOptions.find(
			({ category }) => category === "model",
		);
		const model =
			typeof modelOption?.value === "string" ? modelOption.value : undefined;
		const models: ModelOption[] = (modelOption?.choices ?? []).map(
			({ value, label, description }) => ({
				value,
				label,
				...(description === undefined ? {} : { description }),
			}),
		);
		const modelLabel =
			model === undefined
				? undefined
				: modelOption?.choices?.find(({ value }) => value === model)?.label;
		const effortOption = configOptions.find(
			({ category }) => category === "thought_level",
		);
		const effort =
			typeof effortOption?.value === "string" ? effortOption.value : undefined;
		const promptCount = chat.events.filter(
			({ type }) => type === "prompt",
		).length;
		return {
			provider: chat.provider,
			...(model === undefined ? {} : { model }),
			...(modelLabel === undefined ? {} : { modelLabel }),
			...(effort === undefined ? {} : { effort }),
			models,
			configOptions,
			promptCount,
		};
	};

	const configureStart = async (
		chat: Chat,
		acp: AcpSession,
		config: StartConfig,
	) => {
		if (config.model !== undefined) {
			const modelOption = lastOptions(chat).find(
				({ category }) => category === "model",
			);
			if (
				modelOption === undefined ||
				(modelOption.choices !== undefined &&
					!modelOption.choices.some(({ value }) => value === config.model))
			) {
				throw new Error(
					`Provider ${chat.provider} offers no model ${config.model}`,
				);
			}
			if (modelOption.value !== config.model) {
				await acp.setConfig(modelOption.id, config.model);
			}
		}
		if (config.effort !== undefined || config.thinkingIntent !== undefined) {
			const currentModelLabel =
				config.modelLabel ?? sessionInfoOf(chat).modelLabel;
			const effort = resolveEffortOption(lastOptions(chat), {
				effort: config.effort,
				thinkingIntent: config.thinkingIntent,
				explicit: config.effortExplicit ?? false,
				modelLabel: currentModelLabel,
			});
			if (!effort.ok) throw new Error(effort.problem);
			if (effort.action === "set") {
				await acp.setConfig(effort.configId, effort.value);
			}
		}
	};

	return {
		activate,
		view,
		// The chat views send to: the one made active, or the latest.
		active(worktree: string): string | undefined {
			return (
				store.active(worktree) ??
				[...chats].findLast(([, chat]) => chat.worktree === worktree)?.[0]
			);
		},
		sessionInfo(id: string): SessionInfo | undefined {
			const chat = chats.get(id);
			return chat === undefined ? undefined : sessionInfoOf(chat);
		},
		// The chat's provider; undefined for a chat that is gone.
		provider: (id: string): string | undefined => chats.get(id)?.provider,
		// Whether a chat of the worktree is in a turn.
		busy: (worktree: string): boolean =>
			[...chats.values()].some(
				(chat) => chat.worktree === worktree && workUnderWay(chat.events),
			),
		// Core starts the agent and holds its connection, so a plugin host
		// crash does not end a session (docs/spec/00-overview.md).
		async start(
			worktree: string,
			provider: string,
			config?: StartConfig,
		): Promise<string> {
			const id = randomUUID();
			const chat: Chat = { worktree, provider, agentSession: "", events: [] };
			const ready = open(id, chat, (event) => push(id, chat, event));
			const acp = await connect(chat, ready);
			if (config !== undefined) {
				try {
					await configureStart(chat, acp, config);
				} catch (error) {
					disconnect(id, chat);
					throw error;
				}
			}
			chat.agentSession = acp.id;
			store.add({ id, worktree, provider, agentSession: acp.id });
			chats.set(id, chat);
			for (const [seq, event] of chat.events.entries()) {
				deliver(id, chat, seq, { ...event, at: event.at ?? now() });
			}
			activate(id);
			log
				.forWorktree(worktree)
				.info("agent session started", { sessionId: id, provider });
			return id;
		},
		// Records an active chat with a start failure so deferred worktree
		// launches surface errors in the worktree and its chat UI.
		recordStartError(
			worktree: string,
			provider: string,
			message: string,
		): string {
			const id = randomUUID();
			const chat: Chat = { worktree, provider, agentSession: "", events: [] };
			store.add({ id, worktree, provider, agentSession: "" });
			chats.set(id, chat);
			activate(id);
			push(id, chat, { type: "error", message });
			return id;
		},
		// The chat's worktree and events so far; throws for a chat that is gone.
		chat(id: string): { worktree: string; events: readonly AgentEvent[] } {
			const { worktree, events } = found(id);
			return { worktree, events };
		},
		// Adds an event core makes for the chat, such as an artifact its agent
		// published, as if the agent had sent it.
		add(id: string, event: AgentEvent) {
			push(id, found(id), event);
		},
		// Ends the agents of worktrees not in use, such as archived ones, whose
		// chats resume when they are next needed, and forgets the chats of
		// worktrees no longer listed.
		keep({
			listed: kept,
			inUse,
		}: {
			listed: ReadonlySet<string>;
			inUse: ReadonlySet<string>;
		}) {
			for (const [id, chat] of chats) {
				if (inUse.has(chat.worktree)) continue;
				// Forgotten first, so ending its agent stores nothing more for it.
				if (!kept.has(chat.worktree)) {
					chats.delete(id);
					queues.delete(id);
				}
				// A chat that was out of use before, and connected to nothing
				// since, was ended then or when core started; ending it again
				// would only read its history.
				if (inUseBefore.has(chat.worktree) || chat.connection !== undefined) {
					disconnect(id, chat);
				}
			}
			inUseBefore = inUse;
			for (const [agent, worktree] of agents) {
				if (!inUse.has(worktree)) stop(agent);
			}
		},
		// For when core exits, which leaves no time to wait for them.
		shutdown() {
			for (const agent of agents.keys()) agent.kill();
		},
		// The worktree's chats with their events, oldest first.
		list(worktree: string) {
			return [...chats]
				.filter(([, chat]) => chat.worktree === worktree)
				.map(([sessionId, { provider, events }]) => ({
					sessionId,
					worktree,
					provider,
					events,
				}));
		},
		queued(id: string): QueuedPrompt[] {
			return promptQueue(id).messages;
		},
		dequeue(id: string, message: string) {
			return promptQueue(id).remove(message);
		},
		steerQueued(id: string, message: string) {
			void promptQueue(id).steer(message);
		},
		async prompt(
			id: string,
			text: string,
			attachments: PromptAttachment[],
			details: Pick<QueuedPrompt, "label" | "review" | "workflow"> = {},
		) {
			void promptQueue(id).enqueue({
				id: randomUUID(),
				text,
				attachments,
				...details,
			});
		},
		async steer(id: string, text: string, attachments: PromptAttachment[]) {
			void promptQueue(id).enqueue(
				{ id: randomUUID(), text, attachments },
				true,
			);
		},
		// Ends the chat's agent and starts it again on its session, so it picks
		// up what changed, such as the MCP servers switched off.
		async restart(id: string) {
			const chat = found(id);
			if (workUnderWay(chat.events)) {
				throw new Error("Wait for the turn to end before restarting the agent");
			}
			// One still starting is let finish, then ended.
			await chat.connection?.ready;
			disconnect(id, chat);
			await session(id);
		},
		async setConfig(id: string, configId: string, value: string) {
			await (await session(id)).setConfig(configId, value);
		},
		// A choice the user made, whose permission mode is saved for later
		// agents. What core or a feature sets goes through `setConfig`.
		async pickConfig(id: string, configId: string, value: string) {
			await (await session(id)).setConfig(configId, value);
			const chat = found(id);
			const mapping = permissionModes(chat.provider);
			const mode =
				mapping &&
				pickedPermissionMode(
					mapping,
					{ id: configId, value },
					lastOptions(chat),
				);
			if (mode !== undefined) savePermissionMode(chat.worktree, mode);
		},
		// After the worktree's permission mode changed: the agents running for
		// it take it, and the others when they start.
		async permissionModeChanged(worktree: string) {
			await Promise.all(
				[...chats.values()].flatMap((chat) =>
					chat.worktree === worktree && chat.connection !== undefined
						? [
								chat.connection.ready.then(
									(acp) => applyMode(chat, acp),
									// Its start fails, and says why, on its own.
									() => undefined,
								),
							]
						: [],
				),
			);
		},
		// A chat without a running agent has no turn to stop.
		cancel(id: string) {
			found(id).connection?.opened?.acp.cancel();
		},
		answerPermission(id: string, requestId: string, optionId: string) {
			opened(id).answerPermission(requestId, optionId);
		},
		answerQuestion(id: string, requestId: string, answer: QuestionAnswer) {
			opened(id).answerQuestion(requestId, answer);
		},
	};
};

export type AgentSessions = ReturnType<typeof createAgentSessions>;
