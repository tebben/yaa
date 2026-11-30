<script lang="ts">
import LoaderCircle from "@lucide/svelte/icons/loader-circle";
import Sparkles from "@lucide/svelte/icons/sparkles";
import { Button, Icon, TextArea } from "@yaa/ui";
import type { GitPanelController } from "./git-panel.svelte.ts";
import PrimaryAction from "./PrimaryAction.svelte";

// The commit message with its buttons, at the panel's foot.
let { git }: { git: GitPanelController } = $props();
// With nothing to commit, the one button syncs with the remote instead.
const commits = $derived(git.hasChanges || git.branch.step === undefined);
</script>

<div class="commit">
	<TextArea
		aria-label="Commit message"
		placeholder="Commit message"
		readonly={git.generating}
		bind:value={() => git.message, (value) => (git.message = value ?? "")}
	/>
	<div class={["buttons", { sync: !commits }]}>
		{#if commits}
			<Button
				disabled={!git.canGenerate}
				onclick={git.generate}
				title="Write the message from the changes"
			>
				{#if git.generating}
					<Icon icon={LoaderCircle} class="size-3.5 animate-spin" />
					<span class="generate">Generating</span>
				{:else}
					<Icon icon={Sparkles} class="size-3.5" />
					<span class="generate">Generate</span>
				{/if}
			</Button>
		{/if}
		<PrimaryAction {git} {commits} />
	</div>
</div>

<style>
.commit {
	display: flex;
	flex: none;
	flex-direction: column;
	gap: var(--spacing-2);
	padding: var(--spacing-3);
	border-top: 1px solid var(--color-border);
	container: commit / inline-size;
}

.buttons {
	display: grid;
	grid-template-columns: auto minmax(0, 1fr);
	gap: var(--spacing-2);
}

.sync {
	grid-template-columns: minmax(0, 1fr);
}

/* Generate is its icon alone where both buttons' words do not fit. */
@container commit (max-width: 220px) {
	.generate {
		display: none;
	}
}
</style>
