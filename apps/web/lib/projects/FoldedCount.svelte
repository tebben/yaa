<script lang="ts">
import type { WorktreeState } from "@yaa/contracts/worktree-state";
import StateGlyph from "../StateGlyph.svelte";
import { stateBadges, stateHint } from "../worktree-state.ts";

// A folded project's worktree count, after the badge of its most urgent
// waiting worktree, so one waiting is not hidden in it.
let { count, urgent }: { count: number; urgent: WorktreeState | undefined } =
	$props();
</script>

{#if urgent}
	<span
		class={[
			"ml-auto flex shrink-0 self-center group-hover:hidden",
			stateBadges[urgent].text,
		]}
		title={stateHint(urgent)}
	>
		<StateGlyph state={urgent} class="size-3" />
	</span>
{/if}
{#if count > 0}
	<span
		class={[
			"font-mono text-xs leading-none font-normal text-text-muted tabular-nums group-hover:hidden",
			!urgent && "ml-auto",
		]}
		title="{count} worktrees"
		>{count}</span
	>
{/if}
