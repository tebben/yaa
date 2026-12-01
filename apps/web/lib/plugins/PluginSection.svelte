<script lang="ts">
import { onDestroy, untrack } from "svelte";
import type { MountedSection, SectionSlots } from "./plugin-sections.ts";

// Hosts a plugin-contributed top-level section, wrapped in an error boundary
// keyed by the plugin's loaded version so hot reloads re-mount cleanly.
let {
	sectionId,
	mount,
	slots,
}: {
	sectionId: string;
	mount(id: string, slots: SectionSlots): MountedSection;
	slots: SectionSlots;
} = $props();

const mounted = untrack(() => mount(sectionId, slots));
onDestroy(mounted.dispose);
</script>

<div class="size-full min-h-0 overflow-hidden rounded-panel bg-surface">
	{#key mounted.state.version}
		{#if mounted.state.status === "ready"}
			{@const Section = mounted.state.component}
			{@const context = mounted.state.context}
			<svelte:boundary onerror={mounted.reportRenderError}>
				<Section section={context} />
				{#snippet failed(error)}
					<p class="p-3 text-state-error">
						This section failed: {String(error)}
					</p>
				{/snippet}
			</svelte:boundary>
		{:else if mounted.state.status === "error"}
			<p class="p-3 text-state-error">{mounted.state.message}</p>
		{/if}
	{/key}
</div>
