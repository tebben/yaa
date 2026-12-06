import type { WorktreeState } from "@yaa/contracts/worktree-state";

// How a worktree's state shows wherever it has a badge: its name, what it
// means in a sentence for a tooltip, and its colour as a class written out so
// Tailwind finds it. The shape is `StateGlyph`'s.
export const stateBadges: Record<
	WorktreeState,
	{ label: string; hint: string; text: string }
> = {
	attention: {
		label: "Needs attention",
		hint: "Needs attention: the agent waits for your answer",
		text: "text-state-attention",
	},
	error: {
		label: "Error",
		hint: "Error: the last turn or setup step failed",
		text: "text-state-error",
	},
	running: {
		label: "Running",
		hint: "Running: an agent or a setup step is working",
		text: "text-state-running",
	},
	unread: {
		label: "Unread reply",
		hint: "Unread reply: the agent answered while you were not looking",
		text: "text-state-attention",
	},
	done: {
		label: "Ready to finish",
		hint: "Ready to finish: marked done, or its pull request was merged",
		text: "text-state-done",
	},
	idle: {
		label: "Idle",
		hint: "Idle: nothing is happening",
		text: "text-state-idle",
	},
};
