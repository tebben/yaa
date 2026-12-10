import type { AgentEvent } from "@yaa/contracts/agent-events";
import type { StateEvent } from "./reduce-state.ts";

// How much of a reply or request the switcher gets; it cuts the rest to fit.
const SHORT = 200;

const short = (text: string) =>
	text.replace(/\s+/g, " ").trim().slice(0, SHORT);

// The tool call's title, from the last event that gave one.
const toolTitle = (events: readonly AgentEvent[], toolCallId: string) =>
	events
		.flatMap((event) =>
			(event.type === "tool.start" || event.type === "tool.update") &&
			event.toolCallId === toolCallId &&
			event.title !== undefined
				? [event.title]
				: [],
		)
		.at(-1);

// The start of what the agent wrote since the turn's prompt.
const reply = (events: readonly AgentEvent[]) => {
	const prompt = events.findLastIndex(({ type }) => type === "prompt");
	return short(
		events
			.slice(prompt + 1)
			.flatMap((event) => (event.type === "message" ? [event.text] : []))
			.join("")
			.slice(0, SHORT * 2),
	);
};

// What the chat's newest event means for the worktree's state, undefined for
// one that changes none. `events` is the chat's list, ending with it.
export const chatEvent = (
	source: { worktree: string; chat: string },
	events: readonly AgentEvent[],
	// Whether the user is looking at the chat.
	viewed: boolean,
): StateEvent | undefined => {
	const event = events.at(-1);
	switch (event?.type) {
		case "prompt":
			return { type: "chat.turn.started", ...source };
		case "turn.end":
			return {
				type: "chat.turn.ended",
				...source,
				unread: !viewed,
				reply: reply(events),
			};
		case "error":
			return { type: "chat.turn.failed", ...source, reason: event.message };
		case "agent.working":
			return {
				type: "chat.agent.working",
				...source,
				working: event.working,
			};
		case "agent.waiting":
			return {
				type: "chat.agent.waiting",
				...source,
				waiting: event.tasks.length > 0,
			};
		case "tool.start":
			return {
				type: "chat.tool",
				...source,
				toolCallId: event.toolCallId,
				title: event.title,
			};
		case "tool.end":
			return {
				type: "chat.tool",
				...source,
				toolCallId: event.toolCallId,
				title: undefined,
			};
		case "permission": {
			const title = event.title ?? toolTitle(events, event.toolCallId);
			return {
				type: "chat.request.opened",
				...source,
				requestId: event.requestId,
				kind: "permission",
				text: short(title ?? "Permission requested"),
			};
		}
		case "question":
			return {
				type: "chat.request.opened",
				...source,
				requestId: event.requestId,
				kind: "question",
				text: short(event.message),
			};
		case "permission.resolved":
		case "question.resolved":
			return {
				type: "chat.request.resolved",
				...source,
				requestId: event.requestId,
			};
		case "issueDraft":
			return {
				type: "chat.draft.opened",
				...source,
				draftId: event.id,
				title: short(`Issue draft: ${event.title}`),
			};
		case "issueDraft.resolved":
			return { type: "chat.draft.resolved", ...source, draftId: event.id };
		default:
			return undefined;
	}
};
