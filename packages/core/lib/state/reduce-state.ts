import type { CoreEvent, StepPhase } from "@yaa/contracts/core-events";
import {
	type StateDetail,
	type StateReason,
	type WorktreeState,
	worktreeState,
} from "@yaa/contracts/worktree-state";

// The tool a chat's agent runs now: a state event core folds in but does not
// log, since tools come and go many times a turn. `title` is undefined once
// the tool ended.
export type ToolEvent = {
	type: "chat.tool";
	worktree: string;
	chat: string;
	toolCallId: string;
	title: string | undefined;
};

// What changes a worktree's state: an event core logs, or one it only folds
// in.
export type StateEvent = CoreEvent | ToolEvent;

type Request = { kind: StateReason["kind"]; text: string };

type Chat = {
	turn: "idle" | "running" | "error";
	// What its agent says apart from turns: that it works, and that background
	// tasks it goes on after run.
	working: boolean;
	waiting: boolean;
	// The permission requests and questions waiting for the user, oldest
	// first.
	requests: ReadonlyMap<string, Request>;
	// The titles of the issue drafts waiting for the user, by id, oldest
	// first. Unlike requests they outlast turns and restarts.
	drafts: ReadonlyMap<string, string>;
	// A turn ended with nobody looking, and the reply has not been seen since.
	unread: boolean;
	// The last turn's failure and the start of its reply.
	failure: string;
	reply: string;
	tool?: { id: string; title: string };
	// When the chat's state began.
	since: number;
};

type Steps = {
	state: "idle" | "running" | "error";
	phase: StepPhase;
	// The step that failed and why.
	failure: string;
	since: number;
};

type Done = { done: boolean; reason: string; since: number };

// A workflow run as its worktree sees it (docs/spec/10-workflows.md, Runs).
type Run = {
	state: WorktreeState;
	reason: string;
	label: string;
	since: number;
};

// What a worktree's state comes from: each chat, its setup or teardown
// steps, the done mark, and the workflow runs going on in it.
export type Sources = {
	chats: ReadonlyMap<string, Chat>;
	steps: Steps;
	done: Done;
	runs: ReadonlyMap<string, Run>;
};

export type StateSources = ReadonlyMap<string, Sources>;

type WorktreeEvent = Exclude<StateEvent, { type: "core.started" }>;

// One source as the worktree sees it.
type Source = { state: WorktreeState; since: number; reason?: StateReason };

const noSources: Sources = {
	chats: new Map(),
	steps: { state: "idle", phase: "setup", failure: "", since: 0 },
	done: { done: false, reason: "", since: 0 },
	runs: new Map(),
};

const idleChat: Chat = {
	turn: "idle",
	working: false,
	waiting: false,
	requests: new Map(),
	drafts: new Map(),
	unread: false,
	failure: "",
	reply: "",
	since: 0,
};

const chatState = ({
	turn,
	working,
	waiting,
	requests,
	drafts,
	unread,
}: Chat): WorktreeState => {
	if (requests.size > 0 || drafts.size > 0) return "attention";
	if (turn !== "idle") return turn;
	if (working || waiting) return "running";
	return unread ? "unread" : "idle";
};

const reason = (
	kind: StateReason["kind"],
	text: string | undefined,
): StateReason | undefined =>
	text === undefined || text === "" ? undefined : { kind, text };

const chatSource = (chat: Chat): Source => {
	const state = chatState(chat);
	const [request] = chat.requests.values();
	const [draft] = chat.drafts.values();
	const why = {
		attention: request
			? reason(request.kind, request.text)
			: reason("draft", draft),
		error: reason("error", chat.failure),
		running: reason("tool", chat.tool?.title),
		unread: reason("reply", chat.reply),
		done: undefined,
		idle: undefined,
	}[state];
	return { state, since: chat.since, ...(why && { reason: why }) };
};

const stepsSource = ({ state, phase, failure, since }: Steps): Source => {
	const why =
		state === "error"
			? reason("error", failure)
			: state === "running"
				? reason("tool", phase === "setup" ? "Setting up" : "Tearing down")
				: undefined;
	return { state, since, ...(why && { reason: why }) };
};

const doneSource = ({ done, reason: text, since }: Done): Source => {
	const why = done ? reason("done", text) : undefined;
	return { state: done ? "done" : "idle", since, ...(why && { reason: why }) };
};

const runSource = ({ state, reason: text, since }: Run): Source => {
	const why = state === "idle" ? undefined : reason("workflow", text);
	return { state, since, ...(why && { reason: why }) };
};

const sourcesOf = ({ chats, steps, done, runs }: Sources): Source[] => [
	...[...chats.values()].map(chatSource),
	stepsSource(steps),
	doneSource(done),
	...[...runs.values()].map(runSource),
];

// The label of the worktree's run, if one goes on: the latest, such as a
// child run its parent waits for.
export const runLabelOf = ({ runs }: Sources) => {
	const run = [...runs.values()].at(-1);
	return run === undefined ? undefined : { label: run.label, state: run.state };
};

// Whether the chat has a reply nobody has seen.
export const isUnread = (worktrees: StateSources, chat: string): boolean =>
	[...worktrees.values()].some(({ chats }) => chats.get(chat)?.unread);

export const highestState = (states: readonly WorktreeState[]): WorktreeState =>
	worktreeState.options.find((state) => states.includes(state)) ?? "idle";

export const stateOf = (sources: Sources): WorktreeState =>
	highestState(sourcesOf(sources).map(({ state }) => state));

// When the worktree's state began, from the source that has had it longest,
// and what that source's state is about.
export const detailOf = (sources: Sources): StateDetail => {
	const state = stateOf(sources);
	const [oldest] = sourcesOf(sources)
		.filter((source) => source.state === state)
		.sort((a, b) => a.since - b.since);
	if (oldest === undefined) return { since: 0 };
	return {
		since: oldest.since,
		...(oldest.reason && { reason: oldest.reason }),
	};
};

// The chat after a change, its state beginning now if the change moved it.
const changed = (before: Chat, after: Chat, at: number): Chat =>
	chatState(before) === chatState(after) ? after : { ...after, since: at };

const withChat = (
	sources: Sources,
	id: string,
	at: number,
	update: (chat: Chat) => Chat,
): Sources => {
	const before = sources.chats.get(id) ?? { ...idleChat, since: at };
	return {
		...sources,
		chats: new Map(sources.chats).set(id, changed(before, update(before), at)),
	};
};

const withRequests = (
	sources: Sources,
	id: string,
	at: number,
	change: (requests: Map<string, Request>) => void,
) =>
	withChat(sources, id, at, (chat) => {
		const requests = new Map(chat.requests);
		change(requests);
		return { ...chat, requests };
	});

const withSteps = (
	sources: Sources,
	at: number,
	next: Omit<Steps, "since">,
): Sources => ({
	...sources,
	steps: {
		...next,
		since: next.state === sources.steps.state ? sources.steps.since : at,
	},
});

const withDone = (
	sources: Sources,
	at: number,
	done: boolean,
	why = "",
): Sources => ({
	...sources,
	done: {
		done,
		reason: done ? why : "",
		since: done === sources.done.done ? sources.done.since : at,
	},
});

// New work takes the done mark off and moves on from failed steps.
const movedOn = (sources: Sources, at: number): Sources => {
	const off = withDone(sources, at, false);
	return off.steps.state === "error"
		? withSteps(off, at, { ...off.steps, state: "idle", failure: "" })
		: off;
};

// The chat as its turn starts or ends: what the agent says apart from turns
// stays, and what a turn waited on is gone. A new turn means the user was
// there, so only an ended one leaves a reply unread.
const turned =
	(turn: Chat["turn"], { unread = false, failure = "", reply = "" } = {}) =>
	({ tool: _tool, ...chat }: Chat): Chat => ({
		...chat,
		turn,
		requests: new Map(),
		unread,
		failure,
		reply,
	});

const reduceWorktree = (
	sources: Sources,
	event: WorktreeEvent,
	at: number,
): Sources => {
	switch (event.type) {
		case "worktree.steps.started":
			return withDone(
				withSteps(sources, at, {
					state: "running",
					phase: event.phase,
					failure: "",
				}),
				at,
				false,
			);
		case "worktree.steps.succeeded":
			return withSteps(sources, at, {
				state: "idle",
				phase: event.phase,
				failure: "",
			});
		case "worktree.steps.failed":
			return withSteps(sources, at, {
				state: "error",
				phase: event.phase,
				failure: `${event.step}: ${event.reason}`,
			});
		case "chat.turn.started":
			return withChat(movedOn(sources, at), event.chat, at, turned("running"));
		case "chat.turn.ended":
			return withChat(
				sources,
				event.chat,
				at,
				turned("idle", { unread: event.unread, reply: event.reply }),
			);
		case "chat.turn.failed":
			return withChat(
				sources,
				event.chat,
				at,
				turned("error", { failure: event.reason }),
			);
		case "chat.viewed":
			return withChat(sources, event.chat, at, (chat) => ({
				...chat,
				unread: false,
			}));
		case "chat.agent.working":
			return withChat(
				event.working ? movedOn(sources, at) : sources,
				event.chat,
				at,
				(chat) => ({ ...chat, working: event.working }),
			);
		case "chat.agent.waiting":
			return withChat(sources, event.chat, at, (chat) => ({
				...chat,
				waiting: event.waiting,
			}));
		case "chat.request.opened":
			return withRequests(sources, event.chat, at, (requests) =>
				requests.set(event.requestId, { kind: event.kind, text: event.text }),
			);
		case "chat.request.resolved":
			return withRequests(sources, event.chat, at, (requests) =>
				requests.delete(event.requestId),
			);
		case "chat.draft.opened":
			return withChat(sources, event.chat, at, (chat) => ({
				...chat,
				drafts: new Map(chat.drafts).set(event.draftId, event.title),
			}));
		case "chat.draft.resolved":
			return withChat(sources, event.chat, at, (chat) => {
				const drafts = new Map(chat.drafts);
				drafts.delete(event.draftId);
				return { ...chat, drafts };
			});
		case "chat.tool":
			return withChat(sources, event.chat, at, ({ tool, ...chat }) => {
				if (event.title !== undefined) {
					return {
						...chat,
						tool: { id: event.toolCallId, title: event.title },
					};
				}
				// Another tool that ended leaves this one running.
				return tool === undefined || tool.id === event.toolCallId
					? chat
					: { ...chat, tool };
			});
		case "worktree.done.set":
			return withDone(sources, at, event.done, event.reason);
		case "workflow.run.state": {
			const runs = new Map(sources.runs);
			const before = runs.get(event.run);
			if (event.state === null) {
				runs.delete(event.run);
			} else {
				runs.set(event.run, {
					state: event.state,
					reason: event.reason,
					label: event.label,
					since: before?.state === event.state ? before.since : at,
				});
			}
			return { ...sources, runs };
		}
		case "worktree.error.dismissed": {
			const stepsCleared =
				sources.steps.state === "error"
					? withSteps(sources, at, {
							...sources.steps,
							state: "idle",
							failure: "",
						})
					: sources;
			return {
				...stepsCleared,
				runs: new Map(
					[...stepsCleared.runs].map(([id, run]) => [
						id,
						run.state === "error" ? { ...run, state: "idle", since: at } : run,
					]),
				),
				chats: new Map(
					[...stepsCleared.chats].map(([id, chat]) => [
						id,
						chat.turn === "error"
							? changed(chat, { ...chat, turn: "idle", failure: "" }, at)
							: chat,
					]),
				),
			};
		}
		case "worktree.unread.dismissed":
			return {
				...sources,
				chats: new Map(
					[...sources.chats].map(([id, chat]) => [
						id,
						chat.unread
							? changed(chat, { ...chat, unread: false, reply: "" }, at)
							: chat,
					]),
				),
			};
	}
};

// A core that starts has no turn or step under way: a turn cut off by the
// last one's exit is over, and steps it did not see end have failed. Issue
// drafts still wait.
const restarted = (sources: Sources, at: number): Sources => {
	const { chats, steps } = sources;
	const failed: Sources =
		steps.state === "running"
			? withSteps(sources, at, {
					...steps,
					state: "error",
					failure: "Stopped when yaa closed",
				})
			: sources;
	return {
		...failed,
		chats: new Map(
			[...chats].map(([id, chat]) => [
				id,
				changed(
					chat,
					turned(
						chat.turn === "error" ? "error" : "idle",
						chat,
					)({
						...idleChat,
						drafts: chat.drafts,
						since: chat.since,
					}),
					at,
				),
			]),
		),
	};
};

// Every worktree's state sources after one more event, which happened `at`
// epoch milliseconds (docs/spec/02-worktrees.md).
export const reduceState = (
	worktrees: StateSources,
	event: StateEvent,
	at: number,
): StateSources => {
	if (event.type === "core.started") {
		return new Map(
			[...worktrees].map(([id, sources]) => [id, restarted(sources, at)]),
		);
	}
	return new Map(worktrees).set(
		event.worktree,
		reduceWorktree(worktrees.get(event.worktree) ?? noSources, event, at),
	);
};
