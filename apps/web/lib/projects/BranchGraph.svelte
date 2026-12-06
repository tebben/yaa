<script lang="ts">
import type { WorktreeState } from "@yaa/contracts/worktree-state";
import StateGlyph from "../StateGlyph.svelte";
import { stateBadges } from "../worktree-state.ts";

// The gutter of a worktree's row in the branch graph (docs/design/ui.md):
// the project's trunk, which ends at the last row, and a tick to the node.
// The node is the worktree's state, as a glyph in the state's colour.
let {
	last,
	busy,
	state,
}: { last: boolean; busy: boolean; state: WorktreeState } = $props();
</script>

<svg
	class="h-control w-graph shrink-0 overflow-visible"
	viewBox="0 0 42 26"
	aria-hidden="true"
>
	<path
		class="stroke-border-strong"
		d={last ? "M13.5 0V13.5H28" : "M13.5 0V26M13.5 13.5H28"}
		fill="none"
	/>
	<StateGlyph
		{state}
		{busy}
		class={stateBadges[state].text}
		x="27"
		y="7.5"
		width="12"
		height="12"
	/>
</svg>
