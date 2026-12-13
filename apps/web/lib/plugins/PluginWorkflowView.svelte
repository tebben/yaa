<script lang="ts">
import type { MountedWorkflowView } from "./workflow-views.svelte.ts";

// A plugin's step view, in an error boundary keyed by the plugin's loaded
// version; a failure, or a view no plugin draws, shows in its place.
let {
	mounted,
	missing,
}: { mounted: MountedWorkflowView | undefined; missing: string | undefined } =
	$props();
</script>

{#snippet failure(reason: unknown)}
	<p class="failed" role="alert">{String(reason)}</p>
{/snippet}

{#if mounted === undefined}
	{@render failure(missing)}
{:else}
	{#key mounted.state.version}
		{#if mounted.state.status === "ready"}
			{@const View = mounted.state.component}
			<svelte:boundary onerror={mounted.reportRenderError}>
				<View view={mounted.state.context} />
				{#snippet failed(error)}
					{@render failure(error)}
				{/snippet}
			</svelte:boundary>
		{:else if mounted.state.status === "error"}
			{@render failure(mounted.state.message)}
		{/if}
	{/key}
{/if}

<style>
.failed {
	margin: 0;
	color: var(--color-state-error);
	font-size: var(--text-xs);
}
</style>
