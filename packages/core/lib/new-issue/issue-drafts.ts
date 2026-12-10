import type {
	AgentEvent,
	IssueDraft,
	IssueDraftDecision,
} from "@yaa/contracts/agent-events";
import { issueLabel } from "@yaa/contracts/issue-tracker";

type Options = {
	// A chat's events; throws for a chat that is gone.
	events(sessionId: string): readonly AgentEvent[];
	// Adds an event to the chat, as one of its agent's.
	add(sessionId: string, event: AgentEvent): void;
	// Queues a prompt for the chat, sent once its turn ends.
	prompt(sessionId: string, text: string): void;
};

export type DraftInput = Omit<IssueDraft, "type" | "id">;

// The ids of the chat's drafts that wait for the user.
const openDrafts = (events: readonly AgentEvent[]) => {
	const open = new Set<string>();
	for (const event of events) {
		if (event.type === "issueDraft") open.add(event.id);
		else if (event.type === "issueDraft.resolved") open.delete(event.id);
	}
	return open;
};

// What the agent is told of a decision, as the chat's next prompt.
const decisionLine = (id: string, decision: IssueDraftDecision) =>
	decision.kind === "created"
		? `Issue draft ${id} created as ${issueLabel(decision.key)} (${decision.url})`
		: `Issue draft ${id} discarded`;

// The issues agents draft in their chats, as events of those chats
// (docs/spec/05-agents-chat.md, Issue drafts): a draft waits for the user,
// who decides it, or for the agent, which replaces it.
export const createIssueDrafts = ({ events, add, prompt }: Options) => ({
	// Adds the draft to the chat, numbered after the chat's drafts so far,
	// and resolves the one it replaces.
	show(sessionId: string, input: DraftInput): IssueDraft {
		const all = events(sessionId);
		const { replaces } = input;
		if (replaces !== undefined && !openDrafts(all).has(replaces)) {
			throw new Error(
				`Issue draft ${replaces} is not open in this chat; leave replaces out`,
			);
		}
		const id = String(
			all.filter((event) => event.type === "issueDraft").length + 1,
		);
		if (replaces !== undefined) {
			add(sessionId, {
				type: "issueDraft.resolved",
				id: replaces,
				outcome: { kind: "replaced", by: id },
			});
		}
		const draft = { type: "issueDraft" as const, id, ...input };
		add(sessionId, draft);
		return draft;
	},
	// Folds the draft's card and tells the agent what became of it.
	decide(sessionId: string, id: string, decision: IssueDraftDecision) {
		if (!openDrafts(events(sessionId)).has(id)) {
			throw new Error(`Issue draft ${id} is decided already`);
		}
		add(sessionId, { type: "issueDraft.resolved", id, outcome: decision });
		prompt(sessionId, decisionLine(id, decision));
	},
});

export type IssueDrafts = ReturnType<typeof createIssueDrafts>;
