import * as z from "zod";

// What a worktree, or one source in it such as a chat, is doing, from the
// highest to the lowest: a worktree shows the highest state of its sources
// (docs/spec/02-worktrees.md). The names are those of the state colour
// tokens.
export const worktreeState = z.enum([
	"attention",
	"error",
	"running",
	"unread",
	"done",
	"idle",
]);

export type WorktreeState = z.infer<typeof worktreeState>;

// What a worktree's state is about, for the switcher's rows
// (docs/spec/02-worktrees.md): the permission request, question or issue
// draft waiting, the failure, the start of an unread reply, the tool running,
// or why it is ready to finish.
export const stateReason = z.object({
	kind: z.enum([
		"permission",
		"question",
		"draft",
		"error",
		"reply",
		"tool",
		"done",
	]),
	text: z.string(),
});

// When a worktree's state began, and what it is about when that is known.
export const stateDetail = z.object({
	since: z.number(),
	reason: stateReason.exactOptional(),
});

export type StateReason = z.infer<typeof stateReason>;
export type StateDetail = z.infer<typeof stateDetail>;
