<script lang="ts">
import Info from "@lucide/svelte/icons/info";
import LoaderCircle from "@lucide/svelte/icons/loader-circle";
import Sparkles from "@lucide/svelte/icons/sparkles";
import { Icon, IconButton, TextArea } from "@yaa/ui";
import type { GitPanelController } from "./git-panel.svelte.ts";
import PrimaryAction from "./PrimaryAction.svelte";

// The commit message, with generating it inside, and the button under it, at
// the panel's foot. What the button leads to, when its label does not say,
// shows above the message, so the button stays in its place.
let { git }: { git: GitPanelController } = $props();
const action = $derived(git.action);
</script>

{#snippet generate()}
	<IconButton
		size="row"
		icon={git.generating ? LoaderCircle : Sparkles}
		spinning={git.generating}
		label={git.generating
			? "Generating the commit message"
			: "Generate the message, following what is typed"}
		shortcut={git.keysFor("git.generate")}
		disabled={!git.canGenerate}
		onclick={git.generate}
	/>
{/snippet}

<div class="commit" {@attach git.attachMessage}>
	{#if action.hint}
		<p class="hint" title={action.hint}>
			<Icon icon={Info} class="size-3.5" />
			<span class="text">{action.hint}</span>
		</p>
	{/if}
	<TextArea
		aria-label="Commit message"
		placeholder="Commit message"
		readonly={git.generating}
		action={action.kind === "commit" ? generate : undefined}
		bind:value={() => git.message, (value) => (git.message = value ?? "")}
	/>
	<PrimaryAction {git} />
</div>

<style>
.commit {
	display: flex;
	flex: none;
	flex-direction: column;
	gap: var(--spacing-2);
	padding: var(--spacing-3);
	border-top: 1px solid color-mix(in srgb, var(--color-border) 75%, transparent);
}
.hint {
	display: flex;
	align-items: flex-start;
	gap: var(--spacing-1_5);
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
.text {
	display: -webkit-box;
	overflow: hidden;
	-webkit-box-orient: vertical;
	-webkit-line-clamp: 2;
	line-clamp: 2;
}
.hint :global(svg) {
	flex: none;
	margin-top: var(--spacing-0_5);
}
</style>
