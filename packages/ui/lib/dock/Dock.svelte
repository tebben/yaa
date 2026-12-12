<script lang="ts">
import type { Snippet } from "svelte";
import DockTab from "./DockTab.svelte";
import type { DockController } from "./dock.svelte.ts";
import { portal } from "./portal.ts";

// `empty` shows in place of the panels of a view that has none.
let { dock, empty }: { dock: DockController; empty: Snippet } = $props();
</script>

<!-- A full-screen panel lifts out of the grid over a dimmed window, like a
     dialog; a click beside it puts it back. -->
{#if dock.fullScreen}
	<div
		class="fixed inset-0 z-40 bg-chrome/60"
		role="presentation"
		onpointerdown={dock.exitFullScreen}
	></div>
{/if}
<div class="relative size-full">
	<!-- Panels that are not in the view wait here, unseen. -->
	<div
		class="invisible absolute inset-0 overflow-hidden"
		{@attach dock.parking}
	></div>
	<div
		class={dock.fullScreen
			? "fixed inset-modal-inset z-40 overflow-hidden rounded-overlay border border-border-strong shadow-overlay"
			: "absolute inset-0"}
		{@attach dock.attach}
	></div>
	{#if dock.empty}
		<div class="absolute inset-0" {@attach dock.emptyView}>
			{@render empty()}
		</div>
	{/if}
</div>

<!-- Keep the active panel in step with DOM focus, including quick returns
     before dockview's deferred blur tracking has settled. -->
{#each dock.slots as slot (slot.element)}
	{#if slot.part === "tab"}
		<div class="size-full" {@attach portal(slot.element)}>
			<DockTab
				kind={slot.kind}
				title={slot.title}
				header={dock.headerHost(slot.panelId)}
				ownHeader={dock.hasOwnHeader(slot.panelId)}
				fullScreen={dock.isFullScreen(slot.panelId)}
				folded={dock.isFolded(slot.panelId)}
				foldable={dock.canFold(slot.panelId)}
				summary={dock.summaryOf(slot.panelId)}
				ontogglefold={() => dock.toggleFold(slot.panelId)}
				ontogglefullscreen={() => dock.toggleFullScreen(slot.panelId)}
				onsplit={() => dock.requestSplit(slot.panelId)}
				onclose={() => dock.close(slot.panelId)}
			/>
		</div>
	{:else}
		<div
			class="size-full outline-none"
			tabindex="-1"
			{@attach portal(slot.element)}
			{@attach dock.trackFocus}
			onfocusin={() => dock.focused(slot.panelId)}
		>
			{#if slot.kind}
				<svelte:boundary>
					<slot.kind.component
						kind={slot.kindId}
						frame={dock.frame(slot.panelId)}
					/>
					{#snippet failed(error)}
						<p class="p-3 text-state-error">
							This panel failed: {String(error)}
						</p>
					{/snippet}
				</svelte:boundary>
			{:else}
				<p class="p-3 text-text-muted">
					Nothing provides the panel “{slot.kindId}” now.
				</p>
			{/if}
		</div>
	{/if}
{/each}
