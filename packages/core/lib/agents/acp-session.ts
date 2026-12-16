import {
	type AuthMethod,
	type CreateElicitationResponse,
	client,
	type McpServerStdio,
	type NewSessionRequest,
	PROTOCOL_VERSION,
	RequestError,
	type RequestPermissionResponse,
	type SessionConfigOption,
	type Stream,
} from "@agentclientprotocol/sdk/unstable";
import type {
	AgentEvent,
	PromptAttachment,
	QuestionAnswer,
} from "@yaa/contracts/agent-events";
import { errorMessage } from "@yaa/contracts/errors";
import type { Logger } from "@yaa/contracts/log";
import { CLIENT_BYPASS_VALUE } from "@yaa/contracts/permission-modes";
import { claudeActivity } from "./normalize-claude.ts";
import {
	type NormalizedQuestion,
	normalizeQuestion,
} from "./normalize-question.ts";
import {
	configEvent,
	normalizeUpdate,
	turnTokens,
} from "./normalize-update.ts";
import { promptContent } from "./prompt-content.ts";

export type AgentConnection = {
	// The agent's stdio, or an in-process agent in tests.
	stream: Stream;
	// Resolves when the agent is gone, with how it ended.
	exited: Promise<string>;
};

export type ClientBypass = {
	// The config option id (such as `mode`) that carries the synthetic Bypass
	// choice.
	option: string;
	// The agent's own values to put the session on underneath Bypass, best
	// first (such as `auto`), so the agent prompts as little as it can.
	underlying?: readonly string[] | undefined;
};

export type AcpSessionOptions = {
	agent: AgentConnection;
	cwd: string;
	// The agent's id of a session to resume instead of starting one.
	resume?: string;
	// Sent as `_meta` with the request that opens or resumes the session,
	// from the provider.
	meta?: Record<string, unknown> | undefined;
	// MCP servers the agent connects to besides those its own configuration
	// names.
	mcpServers?: McpServerStdio[];
	clientBypass?: ClientBypass | undefined;
	log: Logger;
	emit(event: AgentEvent): void;
};

type ConfigEvent = Extract<AgentEvent, { type: "config" }>;

export type AcpSession = {
	// The agent's own id for the session.
	readonly id: string;
	// Starts a turn.
	prompt(text: string, attachments: readonly PromptAttachment[]): void;
	// Sends a message into the turn that is running, which the agent reads at
	// its next step. False means the caller must start a new turn.
	steer(
		text: string,
		attachments: readonly PromptAttachment[],
	): Promise<boolean>;
	setConfig(configId: string, value: string): Promise<void>;
	// The options this agent process reported, with its client-side bypass;
	// none when `session/load` or `session/resume` answered without any.
	options(): ConfigEvent["options"] | undefined;
	cancel(): void;
	answerPermission(requestId: string, optionId: string): void;
	answerQuestion(requestId: string, answer: QuestionAnswer): void;
	// Removes the session from the agent's history, where the agent can.
	delete(): Promise<void>;
	close(): void;
};

// Whether the agent says, in the `_meta` of its `initialize` answer, that it
// takes a message into a running turn.
const steeringSupported = (
	meta: Record<string, unknown> | null | undefined,
) => {
	const steering = meta?.["steering"];
	return (
		typeof steering === "object" &&
		steering !== null &&
		(steering as Record<string, unknown>)["supported"] === true
	);
};

// ACP's error for a session the agent opens only once the user signs in.
const AUTH_REQUIRED = -32000;

// The agent opens no session until the user signs in.
export class SignInRequired extends Error {}

// Says how to sign in, in the words of the methods the agent offers, such as
// Copilot CLI's "Run `copilot login` in the terminal".
const signInNeeded = (methods: readonly AuthMethod[]) =>
	new SignInRequired(
		[
			"The agent needs you to sign in.",
			...methods.map(({ name, description }) => description ?? name),
		].join(" "),
	);

// The answer as the agent asked for it (`NormalizedQuestion.content`).
const elicitationResponse = (
	answer: QuestionAnswer,
	content: NormalizedQuestion["content"],
): CreateElicitationResponse =>
	answer.action === "accept"
		? { action: "accept", content: content(answer.values) }
		: { action: answer.action };

// One agent session over ACP (docs/spec/05-agents-chat.md). Core holds the
// connection; every update, request and turn outcome leaves as a normalized
// event. A permission request or question waits until it is answered or the
// turn is cancelled.
export const openAcpSession = async ({
	agent: { stream, exited },
	cwd,
	resume,
	meta,
	mcpServers = [],
	clientBypass,
	log,
	emit,
}: AcpSessionOptions): Promise<AcpSession> => {
	// What every request that opens or resumes a session says.
	const setup: NewSessionRequest = { cwd, mcpServers };
	if (meta !== undefined) setup._meta = meta;
	const permissions = new Map<
		string,
		(response: RequestPermissionResponse) => void
	>();
	// The option id to select if Bypass is turned on while a request waits.
	const allowOption = new Map<string, string>();
	const questions = new Map<string, (answer: QuestionAnswer) => void>();
	let nextRequest = 0;
	let running = false;
	let turnFinished = Promise.resolve();
	// While `session/load` replays the history, which the chat has already.
	let replaying = false;
	let bypassing = false;
	let lastConfig: ConfigEvent | undefined;

	const withBypass = (event: ConfigEvent): ConfigEvent => {
		lastConfig = event;
		if (clientBypass === undefined) return event;
		return {
			...event,
			options: event.options.map((option) => {
				if (option.id !== clientBypass.option || option.choices === undefined) {
					return option;
				}
				const hasBypass = option.choices.some(
					({ value }) => value === CLIENT_BYPASS_VALUE,
				);
				return {
					...option,
					value: bypassing ? CLIENT_BYPASS_VALUE : option.value,
					choices: hasBypass
						? option.choices
						: [
								...option.choices,
								{
									value: CLIENT_BYPASS_VALUE,
									label: "Bypass",
									description: "Auto-approve all tool permission requests.",
								},
							],
				};
			}),
		};
	};

	const emitEvent = (event: AgentEvent) =>
		emit(event.type === "config" ? withBypass(event) : event);

	// Answers a waiting request once, and says so with its `.resolved` event.
	const waitFor = <R>(
		pending: Map<string, (response: R) => void>,
		ask: (requestId: string) => void,
		resolved: (requestId: string, response: R) => AgentEvent,
	) =>
		new Promise<R>((resolve) => {
			const requestId = String(nextRequest++);
			pending.set(requestId, (response) => {
				pending.delete(requestId);
				emit(resolved(requestId, response));
				resolve(response);
			});
			ask(requestId);
		});

	const answer = <R>(
		pending: Map<string, (response: R) => void>,
		requestId: string,
		response: R,
	) => {
		const resolve = pending.get(requestId);
		if (resolve === undefined) throw new Error(`No request ${requestId}`);
		resolve(response);
	};

	// What the agent last said it was doing and waiting on, so each change is
	// one event.
	const said = new Map<AgentEvent["type"], string>([
		[
			"agent.working",
			JSON.stringify({ type: "agent.working", working: false }),
		],
		["agent.waiting", JSON.stringify({ type: "agent.waiting", tasks: [] })],
	]);
	const report = (event: AgentEvent) => {
		const now = JSON.stringify(event);
		if (said.get(event.type) === now) return;
		said.set(event.type, now);
		emit(event);
	};

	const app = client({ name: "yaa" })
		// Claude Code's adapter passes on the SDK's messages a session asks for
		// (docs/decisions/0074-agent-activity.md).
		.onNotification(
			"_claude/sdkMessage",
			(raw: unknown) => raw,
			({ params }) => {
				const event = claudeActivity(params);
				if (event !== undefined) report(event);
			},
		)
		.onNotification("session/update", ({ params }) => {
			if (replaying) return;
			const event = normalizeUpdate(params.update);
			if (event === undefined) {
				log.debug("agent update not used", {
					update: params.update.sessionUpdate,
				});
			} else emitEvent(event);
		})
		.onRequest("session/request_permission", ({ params }) => {
			const allow =
				params.options.find(({ kind }) => kind === "allow_once") ??
				params.options.find(({ kind }) => kind === "allow_always");
			if (bypassing && allow !== undefined) {
				return { outcome: { outcome: "selected", optionId: allow.optionId } };
			}
			return waitFor(
				permissions,
				(requestId) => {
					if (allow !== undefined) allowOption.set(requestId, allow.optionId);
					emit({
						type: "permission",
						requestId,
						toolCallId: params.toolCall.toolCallId,
						title: params.toolCall.title ?? undefined,
						options: params.options.map(({ optionId, name, kind }) => ({
							optionId,
							name,
							kind,
						})),
					});
				},
				(requestId, { outcome }) => {
					allowOption.delete(requestId);
					return {
						type: "permission.resolved",
						requestId,
						optionId: outcome.outcome === "selected" ? outcome.optionId : null,
					};
				},
			);
		})
		.onRequest("elicitation/create", ({ params }) => {
			if (params.mode !== "form" || !("requestedSchema" in params)) {
				log.warn("agent question not shown", { mode: params.mode });
				return { action: "decline" };
			}
			const { fields, unsupported, content } = normalizeQuestion(
				params.requestedSchema,
			);
			if (unsupported.length > 0) {
				log.warn("agent question fields not shown", { unsupported });
			}
			return waitFor(
				questions,
				(requestId) =>
					emit({
						type: "question",
						requestId,
						message: params.message,
						fields,
					}),
				(requestId, { action }) => ({
					type: "question.resolved",
					requestId,
					action,
				}),
			).then((answer) => elicitationResponse(answer, content));
		});

	const connection = app.connect(stream);
	const { agent } = connection;
	const open = async (): Promise<{
		sessionId: string;
		configOptions?: SessionConfigOption[] | null;
		images: boolean;
		deletes: boolean;
		steering: boolean;
	}> => {
		const {
			agentCapabilities,
			authMethods = [],
			_meta: initialized,
		} = await agent.request("initialize", {
			protocolVersion: PROTOCOL_VERSION,
			clientCapabilities: { elicitation: { form: {} } },
			clientInfo: { name: "yaa", version: "0.0.0" },
		});
		// A session refused for want of a sign-in fails with how to sign in.
		const explained = (error: unknown): never => {
			throw error instanceof RequestError && error.code === AUTH_REQUIRED
				? signInNeeded(authMethods)
				: error;
		};
		// Claude Code's adapter says it takes `_session/steering` here, an
		// extension of ACP that sends a message into the running turn.
		const steering = steeringSupported(initialized);
		const images = agentCapabilities?.promptCapabilities?.image === true;
		const deletes = agentCapabilities?.sessionCapabilities?.delete != null;
		if (resume === undefined) {
			const session = await agent
				.request("session/new", setup)
				.catch(explained);
			return { ...session, images, deletes, steering };
		}
		// Resuming keeps the agent's context without replaying it; an agent that
		// can only load replays it, and the chat has it already
		// (docs/decisions/0014-acp-coverage.md).
		if (agentCapabilities?.sessionCapabilities?.resume != null) {
			const session = await agent
				.request("session/resume", { ...setup, sessionId: resume })
				.catch(explained);
			return { ...session, sessionId: resume, images, deletes, steering };
		}
		if (agentCapabilities?.loadSession === true) {
			replaying = true;
			const session = await agent
				.request("session/load", { ...setup, sessionId: resume })
				.catch(explained)
				.finally(() => {
					replaying = false;
				});
			return { ...session, sessionId: resume, images, deletes, steering };
		}
		throw new Error("The agent cannot resume a session: start a new chat");
	};
	const created = await open().catch(async (error: unknown) => {
		if (!connection.signal.aborted) throw error;
		// The connection closes before the process is seen to end, which says
		// why.
		throw new Error(`The agent ${await exited}`);
	});
	const { sessionId, images, deletes, steering } = created;
	emit({ type: "capabilities", images, steering });
	if (created.configOptions != null) {
		emitEvent(configEvent(created.configOptions));
	}

	const cancelPending = () => {
		for (const resolve of permissions.values()) {
			resolve({ outcome: { outcome: "cancelled" } });
		}
		for (const resolve of questions.values()) resolve({ action: "cancel" });
	};

	let closed = false;
	let gone = false;
	// An agent that ends while its session is open has crashed, whether or not
	// a turn was running.
	void exited.then((reason) => {
		if (closed) return;
		gone = true;
		running = false;
		cancelPending();
		report({ type: "agent.working", working: false });
		report({ type: "agent.waiting", tasks: [] });
		emit({ type: "error", message: `The agent ${reason}` });
	});

	const startTurn = (
		text: string,
		attachments: readonly PromptAttachment[],
	) => {
		if (gone) throw new Error("The agent has exited");
		if (running) throw new Error("A turn is already running");
		const { blocks, sent } = promptContent(text, attachments, { images });
		running = true;
		emit({ type: "prompt", text, attachments: sent });
		turnFinished = agent
			.request("session/prompt", { sessionId, prompt: blocks })
			.then(
				({ stopReason, usage }) => {
					running = false;
					emit({ type: "turn.end", stopReason, tokens: turnTokens(usage) });
				},
				(error: unknown) => {
					running = false;
					if (connection.signal.aborted) return;
					emit({ type: "error", message: errorMessage(error) });
				},
			);
	};

	return {
		id: sessionId,
		prompt: startTurn,
		async steer(text, attachments) {
			if (gone) throw new Error("The agent has exited");
			if (!steering)
				throw new Error("The agent cannot take a message into a running turn");
			if (!running) {
				return false;
			}
			const { blocks, sent } = promptContent(text, attachments, { images });
			const { outcome } = await agent.request<{ outcome?: string }>(
				"_session/steering",
				{
					sessionId,
					prompt: blocks,
					_meta: { steering: { idleBehavior: "promptRequired" } },
				},
			);
			// The steering reply may arrive before the old prompt's response.
			if (outcome === "promptRequired") {
				await turnFinished;
				return false;
			}
			emit({ type: "prompt", text, attachments: sent, steered: true });
			return true;
		},
		async setConfig(configId, value) {
			if (gone) throw new Error("The agent has exited");
			if (clientBypass !== undefined && configId === clientBypass.option) {
				if (value === CLIENT_BYPASS_VALUE) {
					bypassing = true;
					for (const [requestId, optionId] of [...allowOption]) {
						permissions.get(requestId)?.({
							outcome: { outcome: "selected", optionId },
						});
					}
					const current = lastConfig?.options.find(({ id }) => id === configId);
					const wanted = clientBypass.underlying ?? [];
					const offered = new Set(
						current?.choices?.map((choice) => choice.value),
					);
					const underlying =
						typeof current?.value === "string" && wanted.includes(current.value)
							? undefined
							: wanted.find((candidate) => offered.has(candidate));
					if (underlying !== undefined) {
						const { configOptions } = await agent.request(
							"session/set_config_option",
							{ sessionId, configId, value: underlying },
						);
						emitEvent(configEvent(configOptions));
					} else if (lastConfig !== undefined) {
						emitEvent(lastConfig);
					}
					return;
				}
				bypassing = false;
			}
			const { configOptions } = await agent.request(
				"session/set_config_option",
				{ sessionId, configId, value },
			);
			emitEvent(configEvent(configOptions));
		},
		options: () => lastConfig && withBypass(lastConfig).options,
		// ACP has the client answer what is still waiting as cancelled.
		cancel() {
			cancelPending();
			void agent.notify("session/cancel", { sessionId });
		},
		answerPermission(requestId, optionId) {
			answer(permissions, requestId, {
				outcome: { outcome: "selected", optionId },
			});
		},
		answerQuestion(requestId, response) {
			answer(questions, requestId, response);
		},
		async delete() {
			if (deletes) await agent.request("session/delete", { sessionId });
		},
		close() {
			closed = true;
			cancelPending();
			connection.close();
		},
	};
};
