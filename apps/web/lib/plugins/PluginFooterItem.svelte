<script lang="ts">
import type { FooterItemContext, FooterItemProps } from "@yaa/plugin-api/ui";
import { onDestroy, untrack } from "svelte";
import type { MountedView } from "../mounted-view.ts";

// A part of the footer that a plugin contributes, wrapped in an error
// boundary keyed by the plugin's loaded version. A failure takes the item's
// place, with the reason in its tooltip.
let {
	id,
	worktree,
	mount,
}: {
	id: string;
	worktree: string;
	mount(
		id: string,
		worktree: string,
	): MountedView<FooterItemContext, FooterItemProps>;
} = $props();

// The footer keys each item by both, so one never changes them.
const mounted = untrack(() => mount(id, worktree));
onDestroy(mounted.dispose);
</script>

{#snippet failure(error: unknown)}
	<span class="shrink-0 text-state-error" title={String(error)}>
		{mounted.state.title} failed
	</span>
{/snippet}

{#key mounted.state.version}
	{#if mounted.state.status === "ready"}
		{@const Item = mounted.state.component}
		{@const context = mounted.state.context}
		<svelte:boundary onerror={mounted.reportRenderError}>
			<Item item={context} />
			{#snippet failed(error)}
				{@render failure(error)}
			{/snippet}
		</svelte:boundary>
	{:else if mounted.state.status === "error"}
		{@render failure(mounted.state.message)}
	{/if}
{/key}
