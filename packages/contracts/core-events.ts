import * as z from "zod";
import { worktreeState } from "./worktree-state.ts";

// A worktree's setup after it is created, or its teardown before its folder
// is removed.
export const stepPhase = z.enum(["setup", "teardown"]);

const stepRun = { worktree: z.string(), phase: stepPhase };
const chat = { worktree: z.string(), chat: z.string() };
const chatRequest = { ...chat, requestId: z.string() };
const chatDraft = { ...chat, draftId: z.string() };
// What a request asks, as the switcher shows it.
export const requestKind = z.enum(["permission", "question"]);

// Events the core writes to its event log. State such as a worktree's is
// derived from them (docs/spec/02-worktrees.md), so each one has a schema and
// is checked on its way into and out of the database. Removing or changing an
// event needs a migration of the rows already stored.
export const coreEvent = z.discriminatedUnion("type", [
	z.object({ type: z.literal("core.started"), pid: z.number().int() }),
	z.object({ type: z.literal("worktree.steps.started"), ...stepRun }),
	z.object({ type: z.literal("worktree.steps.succeeded"), ...stepRun }),
	// `step` is the command, or what else failed; `output` its last lines.
	z.object({
		type: z.literal("worktree.steps.failed"),
		...stepRun,
		step: z.string(),
		reason: z.string(),
		output: z.array(z.string()),
	}),
	z.object({ type: z.literal("chat.turn.started"), ...chat }),
	// A cancelled turn ends too. `unread` says nobody was looking at the chat
	// as it ended, so its reply waits to be read; `reply` is its start, cut
	// short.
	z.object({
		type: z.literal("chat.turn.ended"),
		...chat,
		unread: z.boolean(),
		reply: z.string(),
	}),
	// The user looked at a chat with an unread reply.
	z.object({ type: z.literal("chat.viewed"), ...chat }),
	z.object({
		type: z.literal("chat.turn.failed"),
		...chat,
		reason: z.string(),
	}),
	// The agent reports working, or no longer, apart from its turns.
	z.object({
		type: z.literal("chat.agent.working"),
		...chat,
		working: z.boolean(),
	}),
	// Background tasks the agent goes on after run, or none are left.
	z.object({
		type: z.literal("chat.agent.waiting"),
		...chat,
		waiting: z.boolean(),
	}),
	// A permission request or question the agent waits on, until resolved;
	// `text` is what it asks, cut short.
	z.object({
		type: z.literal("chat.request.opened"),
		...chatRequest,
		kind: requestKind,
		text: z.string(),
	}),
	z.object({ type: z.literal("chat.request.resolved"), ...chatRequest }),
	// An issue draft's card waits for the user, until decided or replaced:
	// unlike a request it outlasts its turn. `title` is the draft's, cut
	// short.
	z.object({
		type: z.literal("chat.draft.opened"),
		...chatDraft,
		title: z.string(),
	}),
	z.object({ type: z.literal("chat.draft.resolved"), ...chatDraft }),
	// The user marked the worktree done, or took the mark off, or its
	// request merged; `reason` says which request, empty for the user's mark.
	z.object({
		type: z.literal("worktree.done.set"),
		worktree: z.string(),
		done: z.boolean(),
		reason: z.string(),
	}),
	// The user dismissed the worktree's error state, returning its errored
	// chats and failed steps to idle.
	z.object({
		type: z.literal("worktree.error.dismissed"),
		worktree: z.string(),
	}),
	// What a workflow run makes of its worktree's state, and the label the
	// left menu shows; a null state once the run ended
	// (docs/spec/10-workflows.md, Runs).
	z.object({
		type: z.literal("workflow.run.state"),
		worktree: z.string(),
		run: z.string(),
		state: worktreeState.nullable(),
		reason: z.string(),
		label: z.string(),
	}),
	// The user marked the worktree's unread replies read without opening it.
	z.object({
		type: z.literal("worktree.unread.dismissed"),
		worktree: z.string(),
	}),
]);

export type CoreEvent = z.infer<typeof coreEvent>;
export type StepPhase = z.infer<typeof stepPhase>;
