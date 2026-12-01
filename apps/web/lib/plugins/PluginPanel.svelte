<script lang="ts">
import type { PanelProps } from "@yaa/ui/dock";
import { onDestroy, untrack } from "svelte";
import { getPanelWorktree } from "../panel-worktree.ts";
import { getPluginPanels } from "./plugin-panels.ts";

// A panel a plugin contributes, wrapped in an error boundary keyed by the
// plugin's loaded version so a hot-reloaded fix renders again
// (docs/spec/03-plugins.md).
let { kind, frame }: PanelProps = $props();
// A slot keeps its kind, worktree and frame for as long as it lives.
const mounted = getPluginPanels().mount(
	untrack(() => kind),
	getPanelWorktree()(),
	untrack(() => frame),
);
onDestroy(mounted.dispose);
</script>

{#key mounted.state.version}
	{#if mounted.state.status === "ready"}
		{@const Panel = mounted.state.component}
		{@const context = mounted.state.context}
		<svelte:boundary onerror={mounted.reportRenderError}>
			<Panel panel={context} />
			{#snippet failed(error)}
				<p class="p-3 text-state-error">This panel failed: {String(error)}</p>
			{/snippet}
		</svelte:boundary>
	{:else if mounted.state.status === "error"}
		<p class="p-3 text-state-error">{mounted.state.message}</p>
	{/if}
{/key}
