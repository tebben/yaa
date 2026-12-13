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

// The name each state is shown by; Done is shown as Ready to finish
// (docs/decisions/0101-unread-replies.md).
export const STATE_LABELS: Record<WorktreeState, string> = {
	attention: "Needs attention",
	error: "Error",
	running: "Running",
	unread: "Unread reply",
	done: "Ready to finish",
	idle: "Idle",
};

// Waiting on you: the worktree is blocked on you, failed, or has a reply you
// have not read. Ready to finish is shown but does not ask you to act
// (docs/decisions/0113-worktree-switcher.md).
export const waitingStates: readonly WorktreeState[] = [
	"attention",
	"error",
	"unread",
];

export const isWaiting = (state: WorktreeState) =>
	waitingStates.includes(state);

// What waits on you among the worktrees, and the most urgent state of those,
// for the rail, the footer, a folded project and the app's badge.
export const waiting = (
	worktrees: readonly { id: string; archived: boolean }[],
	// Those of worktrees that are not idle.
	states: Partial<Record<string, WorktreeState>>,
	// The worktree you are in, which does not count.
	current: string | undefined,
): { count: number; state?: WorktreeState } => {
	const found = worktrees.flatMap(({ id, archived }) => {
		const state = states[id];
		return !archived &&
			id !== current &&
			state !== undefined &&
			isWaiting(state)
			? [state]
			: [];
	});
	const [state] = worktreeState.options.filter((one) => found.includes(one));
	return { count: found.length, ...(state && { state }) };
};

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
		"workflow",
	]),
	text: z.string(),
});

// When a worktree's state began, and what it is about when that is known.
export const stateDetail = z.object({
	since: z.number(),
	reason: stateReason.exactOptional(),
});

// The workflow run going on in a worktree, which the left menu shows beside
// it: its stage and loop round, in the colour of the run's own state.
export const runLabel = z.object({
	label: z.string(),
	state: worktreeState,
});

export type StateReason = z.infer<typeof stateReason>;
export type RunLabel = z.infer<typeof runLabel>;
export type StateDetail = z.infer<typeof stateDetail>;
