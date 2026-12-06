import type { WorktreeState } from "@yaa/contracts/worktree-state";

// How a worktree's state shows wherever it has a badge: its name, and its
// colour as a class written out so Tailwind finds it. The shape is
// `StateGlyph`'s.
export const stateBadges: Record<
	WorktreeState,
	{ label: string; text: string }
> = {
	attention: { label: "Needs attention", text: "text-state-attention" },
	error: { label: "Error", text: "text-state-error" },
	running: { label: "Running", text: "text-state-running" },
	done: { label: "Done", text: "text-state-done" },
	idle: { label: "Idle", text: "text-state-idle" },
};
