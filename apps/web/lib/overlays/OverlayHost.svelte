<script lang="ts">
import { Pane } from "@yaa/ui";
import type { Attachment } from "svelte/attachments";
import type { OverlaysController } from "./overlays.svelte.ts";

// The backdrop and frame of the open overlay, whose component draws the rest.
let { overlays }: { overlays: OverlaysController } = $props();

$effect(() => overlays.closeIfLeft());

// The frame takes focus at once, so no key reaches what is behind it while
// the overlay's module loads.
const focus: Attachment<HTMLElement> = (node) => node.focus();
</script>

{#snippet failure(title: string, error: unknown)}
	<div class="flex h-fit w-[min(var(--spacing-palette),100%)]">
		<Pane {title}>
			<p class="p-3 text-state-error">This failed: {String(error)}</p>
		</Pane>
	</div>
{/snippet}

{#if overlays.open}
	{@const open = overlays.open}
	<!-- Keyed, so each opening mounts a component of its own. -->
	{#key open}
		<div
			class="fixed inset-0 z-50 grid grid-cols-[minmax(0,1fr)] grid-rows-[2fr_minmax(0,auto)_3fr] justify-items-center bg-chrome/60 p-modal-inset"
			role="presentation"
			onpointerdown={(event) => {
				if (event.target !== event.currentTarget) return;
				// Or the press would take focus from where closing put it.
				event.preventDefault();
				overlays.close();
			}}
		>
			<div
				class="row-start-2 flex max-h-[calc(100vh_-_2_*_var(--spacing-modal-inset))] max-w-[calc(100vw_-_2_*_var(--spacing-modal-inset))] min-h-0 min-w-0 outline-none"
				role="dialog"
				aria-modal="true"
				aria-label={open.state.title}
				tabindex="-1"
				{@attach focus}
			>
				{#key open.state.version}
					{#if open.state.status === "ready"}
						{@const Overlay = open.state.component}
						{@const context = open.state.context}
						<svelte:boundary onerror={open.reportRenderError}>
							<Overlay overlay={context} />
							{#snippet failed(error)}
								{@render failure(open.state.title, error)}
							{/snippet}
						</svelte:boundary>
					{:else if open.state.status === "error"}
						{@render failure(open.state.title, open.state.message)}
					{/if}
				{/key}
			</div>
		</div>
	{/key}
{/if}
