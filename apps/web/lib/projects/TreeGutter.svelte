<script lang="ts">
import type { WorktreeState } from "@yaa/contracts/worktree-state";
import StateGlyph from "../StateGlyph.svelte";
import { stateBadges } from "../worktree-state.ts";

// The gutter of a worktree's row in the project tree (docs/design/ui.md):
// the project's indent guide, a hairline down from under its chevron, and
// the worktree's node, its state as a glyph in the state's colour.
let { busy, state }: { busy: boolean; state: WorktreeState } = $props();
</script>

<svg
	class="h-control w-graph shrink-0 overflow-visible"
	viewBox="0 0 42 26"
	aria-hidden="true"
>
	<path class="stroke-border-strong" d="M13.5 0V26" fill="none" />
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
