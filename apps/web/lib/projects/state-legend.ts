import type { WorktreeState } from "@yaa/contracts/worktree-state";
import type { PaletteItem, PaletteSource } from "../palette/index.ts";
import { stateBadges, statesInOrder } from "../worktree-state.ts";

// What each state of a worktree looks like and means, as a step of the
// palette that only reads: the state the worktree shows now comes first.
export const legendPick = (
	current: WorktreeState | undefined,
): PaletteSource => {
	const items = [...statesInOrder]
		.sort((a, b) => Number(b === current) - Number(a === current))
		.map(
			(state): PaletteItem => ({
				id: state,
				label: stateBadges[state].label,
				detail: stateBadges[state].meaning,
				state,
			}),
		);
	return {
		label: "Worktree states",
		placeholder: "Worktree states",
		items: () => items,
		empty: () => "No states",
		accept: () => undefined,
	};
};
