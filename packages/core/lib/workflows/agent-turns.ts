import type { AgentEvent, SessionEvent } from "@yaa/contracts/agent-events";

type PromptEvent = Extract<AgentEvent, { type: "prompt" }>;

type Waiter = {
	worktree: string;
	// The chat, when known before the turn starts.
	chat: string | undefined;
	match(prompt: PromptEvent): boolean;
	started: boolean;
	resolve(result: { chat: string; cancelled: boolean }): void;
	reject(error: Error): void;
};

// Waits for the turn a step sent to end, told by the chats' events: the turn
// whose prompt matches, from its prompt to its end. A queued message of the
// user's that runs first is not it (docs/spec/10-workflows.md, Chats).
export const createAgentTurns = () => {
	const waiters = new Set<Waiter>();
	return {
		wait(
			worktree: string,
			chat: string | undefined,
			match: (prompt: PromptEvent) => boolean,
		): Promise<{ chat: string; cancelled: boolean }> {
			return new Promise((resolve, reject) => {
				const waiter: Waiter = {
					worktree,
					chat,
					match,
					started: false,
					resolve: (result) => {
						waiters.delete(waiter);
						resolve(result);
					},
					reject: (error) => {
						waiters.delete(waiter);
						reject(error);
					},
				};
				waiters.add(waiter);
			});
		},
		event({ worktree, sessionId, event }: SessionEvent) {
			for (const waiter of [...waiters]) {
				if (waiter.worktree !== worktree) continue;
				if (waiter.chat !== undefined && waiter.chat !== sessionId) continue;
				if (!waiter.started) {
					if (
						event.type === "prompt" &&
						!event.steered &&
						waiter.match(event)
					) {
						waiter.started = true;
						waiter.chat = sessionId;
					} else if (event.type === "error" && waiter.chat !== undefined) {
						waiter.reject(new Error(event.message));
					}
					continue;
				}
				switch (event.type) {
					case "turn.end":
						waiter.resolve({
							chat: sessionId,
							cancelled: event.stopReason === "cancelled",
						});
						break;
					case "error":
						waiter.reject(new Error(event.message));
						break;
					case "interrupted":
						waiter.reject(new Error("The turn was cut off"));
						break;
				}
			}
		},
		// Stops waiting on the worktree's turns, as a step is taken over.
		drop(worktree: string) {
			for (const waiter of [...waiters]) {
				if (waiter.worktree === worktree) {
					waiter.reject(new Error("Stopped waiting"));
				}
			}
		},
	};
};

export type AgentTurns = ReturnType<typeof createAgentTurns>;

// The agent's messages after the prompt that `match` finds last.
export const replyAfter = (
	events: readonly AgentEvent[],
	match: (prompt: PromptEvent) => boolean,
): string => {
	let start = -1;
	events.forEach((event, index) => {
		if (event.type === "prompt" && match(event)) start = index;
	});
	if (start < 0) return "";
	return events
		.slice(start + 1)
		.flatMap((event) => (event.type === "message" ? [event.text] : []))
		.join("")
		.trim();
};
