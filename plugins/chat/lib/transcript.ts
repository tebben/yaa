import type {
	AgentEvent,
	IssueDraft,
	QuestionField,
} from "@yaa/contracts/agent-events";
import { optionLabel } from "./chat-summary.ts";
import type { Citation } from "./citations.ts";
import type { TurnStats } from "./turn-stats.ts";

type Event<T extends AgentEvent["type"]> = Extract<AgentEvent, { type: T }>;
type ToolEvent = Event<"tool.start" | "tool.update" | "tool.end">;

export type ConfigOption = Event<"config">["options"][number];
export type ToolOutput = NonNullable<ToolEvent["output"]>[number];

// `key` is the index of the event that started the item, stable while
// later events extend it. `at` is when it started and `until` when it was
// last extended, in epoch milliseconds, for an item of events core stamped.
export type TranscriptItem = {
	key: number;
	at: number | undefined;
	until: number | undefined;
} & (
	| {
			kind: "prompt";
			text: string;
			attachments: Event<"prompt">["attachments"];
			// Sent into a turn that was running.
			steered: boolean;
			// The review action core sent it for, which the chat shows in place
			// of the message the agent reads.
			review: Event<"prompt">["review"];
	  }
	| {
			kind: "message" | "thinking";
			text: string;
			// What the response used, on the last message of a turn.
			stats?: TurnStats | undefined;
	  }
	| {
			kind: "tool";
			toolCallId: string;
			title: string;
			tool: NonNullable<ToolEvent["kind"]>;
			// The agent's name for the tool and its short arguments, when it says.
			name: string | undefined;
			input: NonNullable<ToolEvent["input"]>;
			// `stopped` when the turn ended before the call did.
			status: Event<"tool.start">["status"] | "stopped";
			locations: NonNullable<ToolEvent["locations"]>;
			output: ToolOutput[];
	  }
	| {
			kind: "permission";
			requestId: string;
			title: string;
			options: Event<"permission">["options"];
			// Undefined while the agent waits; null when the turn was cancelled.
			answer: string | null | undefined;
	  }
	| {
			kind: "question";
			requestId: string;
			message: string;
			fields: QuestionField[];
			answer: Event<"question.resolved">["action"] | undefined;
	  }
	// A turn that ended some other way than by the agent finishing, or that
	// yaa closing cut off.
	| {
			kind: "stopped";
			reason: Event<"turn.end">["stopReason"] | "interrupted";
	  }
	// A version of an artifact the agent published.
	| { kind: "artifact"; artifact: Event<"artifact"> }
	// An issue the agent drafted: its number among its turn's drafts and how
	// many the turn has, and what became of it, undefined while it waits.
	| {
			kind: "issueDraft";
			draft: IssueDraft;
			number: number;
			of: number;
			outcome: Event<"issueDraft.resolved">["outcome"] | undefined;
	  }
	// What the knowledge base gave the agent, as cards.
	| { kind: "recall"; recall: Event<"kbRecall"> }
	// The agent started again for the chat.
	| { kind: "resumed" }
	| { kind: "error"; message: string }
);

// A session's events as the chat shows them: chunks joined into one message,
// each tool call as one item, and the latest of the values the agent keeps
// sending (title, plan, usage, commands, options).
export type Transcript = {
	// How many events it holds.
	count: number;
	items: readonly TranscriptItem[];
	title: string | undefined;
	plan: Event<"plan">["entries"];
	usage: Omit<Event<"usage">, "type"> | undefined;
	// The MCP servers and skills the agent started with; undefined for one
	// whose provider lists none.
	context: Omit<Event<"context">, "type"> | undefined;
	commands: Event<"commands">["commands"];
	config: readonly ConfigOption[];
	// Whether the agent takes images in a prompt.
	images: boolean;
	// Whether it takes a message into a running turn.
	steering: boolean;
	// From the turn's start to its end or error, and while the agent starts
	// again to resume the session.
	running: boolean;
	// Whether the agent says it works, which it also does on its own, and the
	// background tasks it goes on after.
	working: boolean;
	waiting: Event<"agent.waiting">["tasks"];
	queued: Event<"queue">["messages"];
	// Each knowledge base item recalled in the chat, by the token agents cite
	// it with.
	citations: Readonly<Record<string, Citation>>;
	// Where the running turn started: when, and what the session had cost.
	turnStart: { at: number | undefined; cost: number | undefined } | undefined;
};

export const EMPTY_TRANSCRIPT: Transcript = {
	count: 0,
	items: [],
	title: undefined,
	plan: [],
	usage: undefined,
	context: undefined,
	commands: [],
	config: [],
	images: false,
	steering: false,
	running: false,
	working: false,
	waiting: [],
	queued: [],
	citations: {},
	turnStart: undefined,
};

// A transcript being extended.
type Draft = Transcript & { items: TranscriptItem[] };

// The citations with a recall's items the chat had not recalled yet, numbered
// on from the last.
const cite = (
	citations: Transcript["citations"],
	recall: Event<"kbRecall">,
): Transcript["citations"] => {
	const next = { ...citations };
	let number = Object.keys(next).length;
	for (const item of recall.items) {
		if (next[item.token] !== undefined) continue;
		number += 1;
		next[item.token] = { number, item };
	}
	return next;
};

const appendText = (
	items: TranscriptItem[],
	key: number,
	kind: "message" | "thinking",
	text: string,
	at: number | undefined,
	until: number | undefined,
) => {
	const last = items.at(-1);
	// A message with what its turn used is whole: what follows is another.
	if (last?.kind === kind && !(last.kind === "message" && last.stats)) {
		items[items.length - 1] = {
			...last,
			text: last.text + text,
			until: until ?? last.until,
		};
	} else items.push({ key, at, until, kind, text });
};

// A start is a new call, even under an id an earlier turn used. An update
// names what changed; what it names replaces what was there, the output
// included (ACP's tool call update).
const applyTool = (
	items: TranscriptItem[],
	key: number,
	event: ToolEvent,
	at: number | undefined,
) => {
	const index =
		event.type === "tool.start"
			? -1
			: items.findLastIndex(
					(item) =>
						item.kind === "tool" && item.toolCallId === event.toolCallId,
				);
	const tool = items[index];
	if (tool?.kind !== "tool") {
		items.push({
			key,
			at,
			until: at,
			kind: "tool",
			toolCallId: event.toolCallId,
			title: event.title ?? event.toolCallId,
			tool: event.kind ?? "other",
			name: event.name,
			input: event.input ?? {},
			status: event.status ?? "pending",
			locations: event.locations ?? [],
			output: event.output ?? [],
		});
		return;
	}
	items[index] = {
		...tool,
		title: event.title ?? tool.title,
		tool: event.kind ?? tool.tool,
		name: event.name ?? tool.name,
		input: event.input ?? tool.input,
		until: at ?? tool.until,
		status: event.status ?? tool.status,
		locations: event.locations ?? tool.locations,
		output: event.output ?? tool.output,
	};
};

// A call still open when its turn ends will report no more.
const endTurn = (draft: Draft) => {
	for (const [index, item] of draft.items.entries()) {
		if (
			item.kind === "tool" &&
			(item.status === "pending" || item.status === "in_progress")
		) {
			draft.items[index] = { ...item, status: "stopped" };
		}
	}
	draft.running = false;
};

// Puts what the turn used on its last message. The cost is what the session
// had cost by then less what it had at the start, for an agent that reports
// the total; a total that fell, as after the agent started again, says nothing
// of this turn.
const statTurn = (
	draft: Draft,
	event: Event<"turn.end">,
	at: number | undefined,
) => {
	const { items, usage, turnStart } = draft;
	const prompted = items.findLastIndex(({ kind }) => kind === "prompt");
	const index = items.findLastIndex(({ kind }) => kind === "message");
	const message = items[index];
	if (index < prompted || message?.kind !== "message") return;
	const model = draft.config.find(({ category }) => category === "model");
	const spent =
		usage?.cost === undefined
			? undefined
			: usage.cost.amount - (turnStart?.cost ?? 0);
	items[index] = {
		...message,
		stats: {
			model: usage?.model ?? (model && optionLabel(model)),
			tokens: event.tokens && {
				total: event.tokens.total,
				input: event.tokens.input,
				output: event.tokens.output,
				thought: event.tokens.thought,
				cacheRead: event.tokens.cacheRead,
				cacheWrite: event.tokens.cacheWrite,
			},
			took:
				at === undefined || turnStart?.at === undefined
					? undefined
					: at - turnStart.at,
			cost:
				usage?.cost !== undefined && spent !== undefined && spent >= 0
					? { amount: spent, currency: usage.cost.currency }
					: undefined,
		},
	};
};

// The draft after the turn's others, each of which counts it.
const addDraft = (
	items: TranscriptItem[],
	key: number,
	at: number | undefined,
	draft: Event<"issueDraft">,
) => {
	const start = items.findLastIndex((item) => item.kind === "prompt") + 1;
	const of =
		items.slice(start).filter((item) => item.kind === "issueDraft").length + 1;
	for (let index = start; index < items.length; index++) {
		const item = items[index];
		if (item?.kind === "issueDraft") items[index] = { ...item, of };
	}
	items.push({
		key,
		at,
		until: at,
		kind: "issueDraft",
		draft,
		number: of,
		of,
		outcome: undefined,
	});
};

// What the turn waited on goes unanswered.
const interrupt = (draft: Draft) => {
	endTurn(draft);
	for (const [index, item] of draft.items.entries()) {
		if (item.kind === "permission" && item.answer === undefined) {
			draft.items[index] = { ...item, answer: null };
		} else if (item.kind === "question" && item.answer === undefined) {
			draft.items[index] = { ...item, answer: "cancel" };
		}
	}
};

const toolTitle = (items: readonly TranscriptItem[], toolCallId: string) => {
	const tool = items.findLast(
		(item) => item.kind === "tool" && item.toolCallId === toolCallId,
	);
	return tool?.kind === "tool" ? tool.title : toolCallId;
};

const resolve = (
	items: TranscriptItem[],
	kind: "permission" | "question",
	requestId: string,
	update: (item: TranscriptItem) => TranscriptItem,
) => {
	const index = items.findLastIndex(
		(item) =>
			item.kind === kind && "requestId" in item && item.requestId === requestId,
	);
	const item = items[index];
	if (item !== undefined) items[index] = update(item);
};

const apply = (draft: Draft, event: AgentEvent) => {
	const { items, count: key } = draft;
	const { at } = event;
	switch (event.type) {
		case "queue":
			draft.queued = event.messages;
			break;
		case "queue.error":
			items.push({ key, at, until: at, kind: "error", message: event.message });
			break;
		// Sent when the session opens, which ends a resume.
		case "capabilities":
			draft.images = event.images;
			draft.steering = event.steering === true;
			draft.running = false;
			break;
		case "resuming":
			items.push({ key, at, until: at, kind: "resumed" });
			draft.running = true;
			break;
		case "interrupted":
			interrupt(draft);
			items.push({
				key,
				at,
				until: at,
				kind: "stopped",
				reason: "interrupted",
			});
			break;
		case "agent.working":
			draft.working = event.working;
			break;
		case "agent.waiting":
			draft.waiting = event.tasks;
			break;
		case "prompt":
			items.push({
				key,
				at,
				until: at,
				kind: "prompt",
				text: event.text,
				attachments: event.attachments,
				steered: event.steered === true,
				review: event.review,
			});
			// A message sent into a turn starts nothing.
			if (!draft.running) {
				draft.turnStart = { at, cost: draft.usage?.cost?.amount };
			}
			draft.running = true;
			break;
		case "message":
		case "thinking":
			appendText(items, key, event.type, event.text, at, event.until ?? at);
			break;
		case "tool.start":
		case "tool.update":
		case "tool.end":
			applyTool(items, key, event, at);
			break;
		case "permission":
			items.push({
				key,
				at,
				until: at,
				kind: "permission",
				requestId: event.requestId,
				title: event.title ?? toolTitle(items, event.toolCallId),
				options: event.options,
				answer: undefined,
			});
			break;
		case "permission.resolved":
			resolve(items, "permission", event.requestId, (item) =>
				item.kind === "permission" ? { ...item, answer: event.optionId } : item,
			);
			break;
		case "question":
			items.push({
				key,
				at,
				until: at,
				kind: "question",
				requestId: event.requestId,
				message: event.message,
				fields: event.fields,
				answer: undefined,
			});
			break;
		case "question.resolved":
			resolve(items, "question", event.requestId, (item) =>
				item.kind === "question" ? { ...item, answer: event.action } : item,
			);
			break;
		case "turn.end":
			endTurn(draft);
			statTurn(draft, event, at);
			if (event.stopReason !== "end_turn") {
				items.push({
					key,
					at,
					until: at,
					kind: "stopped",
					reason: event.stopReason,
				});
			}
			break;
		case "error":
			endTurn(draft);
			items.push({ key, at, until: at, kind: "error", message: event.message });
			break;
		case "artifact":
			items.push({ key, at, until: at, kind: "artifact", artifact: event });
			break;
		case "issueDraft":
			addDraft(items, key, at, event);
			break;
		case "kbRecall":
			items.push({ key, at, until: at, kind: "recall", recall: event });
			draft.citations = cite(draft.citations, event);
			break;
		case "issueDraft.resolved": {
			const index = items.findLastIndex(
				(item) => item.kind === "issueDraft" && item.draft.id === event.id,
			);
			const item = items[index];
			if (item?.kind === "issueDraft") {
				items[index] = { ...item, outcome: event.outcome };
			}
			break;
		}
		case "title":
			draft.title = event.title;
			break;
		case "plan":
			draft.plan = event.entries;
			break;
		case "usage":
			draft.usage = {
				used: event.used,
				size: event.size,
				model: event.model,
				cost: event.cost,
			};
			break;
		case "context":
			draft.context = {
				mcpServers: event.mcpServers,
				skills: event.skills,
			};
			break;
		case "commands":
			draft.commands = event.commands;
			break;
		case "config":
			draft.config = event.options;
			break;
	}
	draft.count += 1;
};

// The transcript with the events that follow it. Items no event touched stay
// the same objects, so only what changed renders again.
export const appendEvents = (
	before: Transcript,
	events: readonly AgentEvent[],
): Transcript => {
	const draft: Draft = { ...before, items: [...before.items] };
	for (const event of events) apply(draft, event);
	if (
		draft.items.length === before.items.length &&
		draft.items.every((item, index) => item === before.items[index])
	)
		return { ...draft, items: before.items };
	return draft;
};
