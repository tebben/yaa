import * as z from "zod";
import { issueVisibility } from "./issue-tracker.ts";
import { documentKind } from "./kb.ts";

// The normalized events of an agent session (docs/spec/05-agents-chat.md).
// Core turns each agent's ACP messages into these; the chat, worktree state
// and plugins only ever see them.

// The tokens an agent reports for a turn or a request, as it counts them
// (docs/decisions/0104-token-buckets.md says how they map to usage).
export const reportedTokens = z.object({
	input: z.number(),
	output: z.number(),
	total: z.number(),
	thought: z.number().optional(),
	cacheRead: z.number().optional(),
	cacheWrite: z.number().optional(),
});

const toolKind = z.enum([
	"read",
	"edit",
	"delete",
	"move",
	"search",
	"execute",
	"think",
	"fetch",
	"switch_mode",
	"other",
]);
const toolStatus = z.enum(["pending", "in_progress", "completed", "failed"]);

const location = z.object({
	path: z.string(),
	line: z.number().int().optional(),
});

// What a tool call produced: text, a file edit, or a terminal the agent ran.
const toolOutput = z.discriminatedUnion("type", [
	z.object({ type: z.literal("text"), text: z.string() }),
	z.object({
		type: z.literal("diff"),
		path: z.string(),
		oldText: z.string().optional(),
		newText: z.string(),
	}),
	z.object({ type: z.literal("terminal"), terminalId: z.string() }),
]);

// What a tool call was given: its short text and number arguments by name,
// such as a search's pattern or a skill's name. Long text is cut and nested
// values are left out, so an edit's file contents are not sent twice.
const toolInput = z.record(
	z.string(),
	z.union([z.string(), z.number(), z.boolean()]),
);

const tool = {
	toolCallId: z.string(),
	// The agent's own name for the tool, from an agent that says it.
	name: z.string().optional(),
	input: toolInput.optional(),
	title: z.string().optional(),
	kind: toolKind.optional(),
	locations: z.array(location).optional(),
	output: z.array(toolOutput).optional(),
};

const choice = z.object({ value: z.string(), label: z.string() });

// A value of a config option, with what the agent says about it: a line of
// description, and a short note to show beside it, such as the cost of a
// model.
const configChoice = choice.extend({
	description: z.string().optional(),
	detail: z.string().optional(),
});

// One field of an agent question, from the JSON Schema of an ACP form
// elicitation. `description` says more than the title does, as Claude Code
// puts the question itself there when it asks several. A choice with
// `multiple` takes several values. `other` lets the user answer in words
// instead, and names the value that holds them: the text field the agent
// sends beside the choice, or a name core gives them when it sends none.
const described = { description: z.string().optional() };

export const questionField = z.discriminatedUnion("kind", [
	z.object({
		kind: z.literal("text"),
		name: z.string(),
		title: z.string(),
		...described,
		required: z.boolean(),
	}),
	z.object({
		kind: z.literal("number"),
		name: z.string(),
		title: z.string(),
		...described,
		required: z.boolean(),
		integer: z.boolean(),
	}),
	z.object({
		kind: z.literal("boolean"),
		name: z.string(),
		title: z.string(),
		...described,
		required: z.boolean(),
	}),
	z.object({
		kind: z.literal("choice"),
		name: z.string(),
		title: z.string(),
		...described,
		required: z.boolean(),
		multiple: z.boolean(),
		choices: z.array(choice.extend(described)),
		other: z.object({ name: z.string(), ...described }).optional(),
	}),
]);

export const questionAnswer = z.discriminatedUnion("action", [
	z.object({
		action: z.literal("accept"),
		values: z.record(
			z.string(),
			z.union([z.string(), z.number(), z.boolean(), z.array(z.string())]),
		),
	}),
	z.object({ action: z.literal("decline") }),
	z.object({ action: z.literal("cancel") }),
]);

export const stopReason = z.enum([
	"end_turn",
	"max_tokens",
	"max_turn_requests",
	"refusal",
	"cancelled",
]);

// What a prompt carries besides its text: a file on this machine, which the
// agent reads itself, an image sent with the prompt, in base64, or an issue,
// sent as text (docs/spec/04-connectors.md). The prompt's text marks where
// each sits (`prompt-parts.ts`).
export const promptAttachment = z.discriminatedUnion("type", [
	z.object({ type: z.literal("file"), path: z.string() }),
	z.object({
		type: z.literal("image"),
		name: z.string(),
		mimeType: z.string(),
		data: z.string(),
	}),
	z.object({
		type: z.literal("issue"),
		key: z.string(),
		title: z.string(),
		description: z.string(),
		url: z.string(),
	}),
]);

// An attachment as the prompt event keeps it, without an image's data or an
// issue's description.
const sentAttachment = z.discriminatedUnion("type", [
	z.object({ type: z.literal("file"), path: z.string() }),
	z.object({ type: z.literal("image"), name: z.string() }),
	z.object({
		type: z.literal("issue"),
		key: z.string(),
		title: z.string(),
		url: z.string(),
	}),
]);

// A prompt that is an action of a worktree's review
// (docs/spec/14-review.md): what it does, the annotations it is about, and
// what the user typed for it, such as a question or how to fix a finding.
export const promptReview = z.object({
	worktree: z.string(),
	ids: z.array(z.string()),
	action: z.enum(["start", "ask", "fix", "rereview", "verify", "draftReplies"]),
	note: z.string().optional(),
});

// The workflow run step a prompt is sent for (docs/spec/10-workflows.md,
// Chats and the user).
export const promptWorkflow = z.object({
	run: z.string(),
	step: z.string(),
});

export const queuedPrompt = z.object({
	id: z.string(),
	text: z.string(),
	attachments: z.array(promptAttachment),
	label: z.string().optional(),
	review: promptReview.optional(),
	workflow: promptWorkflow.optional(),
});

export type QueuedPrompt = z.infer<typeof queuedPrompt>;
export type PromptReview = z.infer<typeof promptReview>;
export type PromptWorkflow = z.infer<typeof promptWorkflow>;

// An issue the agent drafted with yaa's `issue_draft` tool, which the chat
// shows as a card for the user to decide (docs/spec/05-agents-chat.md, Issue
// drafts). `id` numbers the chat's drafts from 1; `replaces` is the id of an
// open draft this one takes the place of. The assignee and the tracker's
// fields are as the agent named them. `tracker` is where the issue would go,
// as the tool found it.
export const issueDraft = z.object({
	type: z.literal("issueDraft"),
	id: z.string(),
	title: z.string(),
	body: z.string(),
	labels: z.array(z.string()),
	assignee: z.string().nullable(),
	fields: z.record(z.string(), z.string()),
	replaces: z.string().optional(),
	tracker: z.object({
		name: z.string(),
		repo: z.string(),
		visibility: issueVisibility,
	}),
});

// What the user decided of a draft: created as an issue, or discarded.
export const issueDraftDecision = z.discriminatedUnion("kind", [
	z.object({
		kind: z.literal("created"),
		key: z.string(),
		url: z.string(),
		title: z.string(),
	}),
	z.object({ kind: z.literal("discarded") }),
]);

// What yaa's knowledge base tools gave the agent, which the chat shows as
// recall cards under the tool's row (docs/spec/05-agents-chat.md, Knowledge
// recall). Each item has the token the agent cites it by, such as
// `[kb:12 p.3]` or `[fact:4]`; the chat shows those tokens in its replies as
// numbered chips. Only results go here: a search that found nothing or a
// read that was refused sends none.
export const recallPassage = z.object({
	kind: z.literal("passage"),
	token: z.string(),
	document: z.number().int(),
	title: z.string(),
	documentKind,
	space: z.string(),
	spaceName: z.string(),
	headingPath: z.array(z.string()),
	pageFrom: z.number().int().nullable(),
	pageTo: z.number().int().nullable(),
	// Plain text, the start of the passage or page.
	text: z.string(),
	sourceUri: z.string().nullable(),
});

export const recallFact = z.object({
	kind: z.literal("fact"),
	token: z.string(),
	fact: z.number().int(),
	title: z.string(),
	body: z.string(),
	space: z.string(),
	spaceName: z.string(),
});

export const kbRecall = z.object({
	type: z.literal("kbRecall"),
	tool: z.enum(["kb_search", "kb_get"]),
	// What kb_search was asked; null for kb_get.
	query: z.string().nullable(),
	items: z.array(z.discriminatedUnion("kind", [recallPassage, recallFact])),
});

export type IssueDraft = z.infer<typeof issueDraft>;
export type KbRecall = z.infer<typeof kbRecall>;
export type RecallPassage = z.infer<typeof recallPassage>;
export type RecallFact = z.infer<typeof recallFact>;
export type IssueDraftDecision = z.infer<typeof issueDraftDecision>;

const events = z.discriminatedUnion("type", [
	z.object({ type: z.literal("queue"), messages: z.array(queuedPrompt) }),
	z.object({ type: z.literal("queue.error"), message: z.string() }),
	// What the agent takes in a prompt, sent once when the session opens.
	z.object({
		type: z.literal("capabilities"),
		images: z.boolean(),
		// Whether a message can be sent into a running turn.
		steering: z.boolean().optional(),
	}),
	// Whether the agent is working, in a turn or on its own, as when it goes
	// on after a background command ended; sent as it changes, by an agent
	// that says it.
	z.object({ type: z.literal("agent.working"), working: z.boolean() }),
	// The background tasks that run now, which the agent goes on after; the
	// whole list each time it changes, by an agent that says it.
	z.object({
		type: z.literal("agent.waiting"),
		tasks: z.array(z.object({ id: z.string(), description: z.string() })),
	}),
	// What the user sent, which starts a turn.
	z.object({
		type: z.literal("prompt"),
		text: z.string(),
		attachments: z.array(sentAttachment),
		// Sent into a turn that was running, not as the start of one.
		steered: z.boolean().optional(),
		review: promptReview.optional(),
		workflow: promptWorkflow.optional(),
	}),
	// A run of chunks is stored as one, with when its last chunk came.
	z.object({
		type: z.literal("message"),
		text: z.string(),
		until: z.number().optional(),
	}),
	z.object({
		type: z.literal("thinking"),
		text: z.string(),
		until: z.number().optional(),
	}),
	z.object({
		type: z.literal("tool.start"),
		...tool,
		title: z.string(),
		status: toolStatus,
	}),
	z.object({
		type: z.literal("tool.update"),
		...tool,
		status: toolStatus.optional(),
	}),
	z.object({
		type: z.literal("tool.end"),
		...tool,
		status: z.enum(["completed", "failed"]),
	}),
	z.object({
		type: z.literal("plan"),
		entries: z.array(
			z.object({
				content: z.string(),
				priority: z.enum(["high", "medium", "low"]),
				status: z.enum(["pending", "in_progress", "completed"]),
			}),
		),
	}),
	// The agent waits for an answer until a matching `.resolved` event.
	z.object({
		type: z.literal("permission"),
		requestId: z.string(),
		toolCallId: z.string(),
		// Missing when the agent leaves it to the tool call's own title.
		title: z.string().optional(),
		options: z.array(
			z.object({
				optionId: z.string(),
				name: z.string(),
				kind: z.enum([
					"allow_once",
					"allow_always",
					"reject_once",
					"reject_always",
				]),
			}),
		),
	}),
	// Null when the turn was cancelled before an answer.
	z.object({
		type: z.literal("permission.resolved"),
		requestId: z.string(),
		optionId: z.string().nullable(),
	}),
	z.object({
		type: z.literal("question"),
		requestId: z.string(),
		message: z.string(),
		fields: z.array(questionField),
	}),
	z.object({
		type: z.literal("question.resolved"),
		requestId: z.string(),
		action: z.enum(["accept", "decline", "cancel"]),
	}),
	// Slash commands and skills the agent offers.
	z.object({
		type: z.literal("commands"),
		commands: z.array(
			z.object({
				name: z.string(),
				description: z.string(),
				hint: z.string().optional(),
			}),
		),
	}),
	// The MCP servers and skills the session opened with, for a provider that
	// lists them; sent each time the agent starts for the chat
	// (docs/spec/09-mcp-skills.md).
	z.object({
		type: z.literal("context"),
		mcpServers: z.array(z.string()),
		skills: z.array(z.string()),
	}),
	// A file the agent made for the user to look at, published with yaa's
	// `artifact_publish` tool or kept by the user (docs/spec/05-agents-chat.md).
	// Core copies it into a folder of its own, `folder`, where `file` is what
	// opens; `source` is where the agent wrote it. A new version of an
	// artifact has its id and the next version number.
	z.object({
		type: z.literal("artifact"),
		id: z.string(),
		version: z.number().int().positive(),
		title: z.string(),
		summary: z.string().optional(),
		folder: z.string(),
		file: z.string(),
		source: z.string(),
	}),
	issueDraft,
	kbRecall,
	// The draft is decided, or a later draft replaced it; either way its card
	// waits no more.
	z.object({
		type: z.literal("issueDraft.resolved"),
		id: z.string(),
		outcome: z.union([
			issueDraftDecision,
			z.object({ kind: z.literal("replaced"), by: z.string() }),
		]),
	}),
	z.object({ type: z.literal("title"), title: z.string() }),
	// The session's config options, grouped by category (model,
	// thought_level, mode); sent again whenever the agent changes them.
	z.object({
		type: z.literal("config"),
		options: z.array(
			z.object({
				id: z.string(),
				name: z.string(),
				category: z.string().optional(),
				value: z.union([z.string(), z.boolean()]),
				choices: z.array(configChoice).optional(),
			}),
		),
	}),
	z.object({
		type: z.literal("usage"),
		used: z.number(),
		size: z.number(),
		// The model the usage is of, from an agent that says: it can differ
		// from the one picked, as when that is `default` or `auto`.
		model: z.string().optional(),
		cost: z.object({ amount: z.number(), currency: z.string() }).optional(),
	}),
	z.object({
		type: z.literal("turn.end"),
		stopReason,
		tokens: reportedTokens.optional(),
	}),
	// The turn failed, or the agent process could not be reached.
	z.object({ type: z.literal("error"), message: z.string() }),
	// Core starts the agent again for a chat whose agent is not running, after
	// a restart or a crash, and resumes its session; `error` follows when it
	// cannot.
	z.object({ type: z.literal("resuming") }),
	// The turn was under way when yaa last closed: it is over, and what it
	// waited on was never answered.
	z.object({ type: z.literal("interrupted") }),
]);

// Core stamps each event with when it got it, in epoch milliseconds; the
// events of chats stored before that carry none.
export const agentEvent = events.and(z.object({ at: z.number().optional() }));

// An event as core sends it: numbered per session from 0, so a client that
// read the session's history can skip events it already has.
export const sessionEvent = z.object({
	sessionId: z.string(),
	worktree: z.string(),
	provider: z.string(),
	seq: z.number().int(),
	event: agentEvent,
});

export type AgentEvent = z.infer<typeof agentEvent>;
export type SessionEvent = z.infer<typeof sessionEvent>;
export type PromptAttachment = z.infer<typeof promptAttachment>;
export type ToolKind = z.infer<typeof toolKind>;
export type QuestionField = z.infer<typeof questionField>;
export type QuestionAnswer = z.infer<typeof questionAnswer>;
export type StopReason = z.infer<typeof stopReason>;
