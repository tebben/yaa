import {
	type WorktreeState,
	worktreeState,
} from "@yaa/contracts/worktree-state";

// How a worktree's state shows wherever it has a badge: its name, what it
// means, and its colour as a class written out so Tailwind finds it. The shape
// is `StateGlyph`'s.
export const stateBadges: Record<
	WorktreeState,
	{ label: string; meaning: string; text: string }
> = {
	attention: {
		label: "Needs attention",
		meaning: "the agent waits for your answer",
		text: "text-state-attention",
	},
	error: {
		label: "Error",
		meaning: "the last turn or setup step failed",
		text: "text-state-error",
	},
	running: {
		label: "Running",
		meaning: "an agent or a setup step is working",
		text: "text-state-running",
	},
	unread: {
		label: "Unread reply",
		meaning: "the agent answered while you were not looking",
		text: "text-state-attention",
	},
	done: {
		label: "Ready to finish",
		meaning: "marked done, or its pull request was merged",
		text: "text-state-done",
	},
	idle: {
		label: "Idle",
		meaning: "nothing is happening",
		text: "text-state-idle",
	},
};

// The state's name and meaning in one line, for a tooltip.
export const stateHint = (state: WorktreeState): string =>
	`${stateBadges[state].label}: ${stateBadges[state].meaning}`;

// The states from the one a worktree shows first to the one it shows last.
export const statesInOrder: readonly WorktreeState[] = worktreeState.options;
