import {
	STATE_LABELS,
	type WorktreeState,
	worktreeState,
} from "@yaa/contracts/worktree-state";

// How a worktree's state shows wherever it has a badge: its name, what it
// means, and its colour as text and as a fill, classes written out so
// Tailwind finds them. The shape is `StateGlyph`'s.
export const stateBadges: Record<
	WorktreeState,
	{ label: string; meaning: string; text: string; fill: string }
> = {
	attention: {
		label: STATE_LABELS.attention,
		meaning: "the agent waits for your answer",
		text: "text-state-attention",
		fill: "bg-state-attention",
	},
	error: {
		label: STATE_LABELS.error,
		meaning: "the last turn or setup step failed",
		text: "text-state-error",
		fill: "bg-state-error",
	},
	running: {
		label: STATE_LABELS.running,
		meaning: "an agent or a setup step is working",
		text: "text-state-running",
		fill: "bg-state-running",
	},
	unread: {
		label: STATE_LABELS.unread,
		meaning: "the agent answered while you were not looking",
		text: "text-state-attention",
		fill: "bg-state-attention",
	},
	done: {
		label: STATE_LABELS.done,
		meaning: "marked done, or its pull request was merged",
		text: "text-state-done",
		fill: "bg-state-done",
	},
	idle: {
		label: STATE_LABELS.idle,
		meaning: "nothing is happening",
		text: "text-state-idle",
		fill: "bg-state-idle",
	},
};

// The state's name and meaning in one line, for a tooltip.
export const stateHint = (state: WorktreeState): string =>
	`${stateBadges[state].label}: ${stateBadges[state].meaning}`;

// The states from the one a worktree shows first to the one it shows last.
export const statesInOrder: readonly WorktreeState[] = worktreeState.options;
