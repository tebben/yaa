<script lang="ts">
import LoaderCircle from "@lucide/svelte/icons/loader-circle";
import Sparkles from "@lucide/svelte/icons/sparkles";
import { IconButton, TextArea } from "@yaa/ui";
import type { GitPanelController } from "./git-panel.svelte.ts";
import PrimaryAction from "./PrimaryAction.svelte";

// The commit message, with generating it inside, and the button under it, at
// the panel's foot.
let { git }: { git: GitPanelController } = $props();
// With nothing to commit, the one button syncs with the remote instead.
const commits = $derived(git.hasChanges || git.branch.step === undefined);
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

<div class="commit">
	<TextArea
		aria-label="Commit message"
		placeholder="Commit message"
		readonly={git.generating}
		action={commits ? generate : undefined}
		bind:value={() => git.message, (value) => (git.message = value ?? "")}
	/>
	<PrimaryAction {git} {commits} />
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
</style>
