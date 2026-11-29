<script lang="ts">
import Check from "@lucide/svelte/icons/check";
import LoaderCircle from "@lucide/svelte/icons/loader-circle";
import Sparkles from "@lucide/svelte/icons/sparkles";
import { Button, Icon, TextArea } from "@yaa/ui";
import type { GitPanelController } from "./git-panel.svelte.ts";

// The commit message with its buttons, at the panel's foot.
let { git }: { git: GitPanelController } = $props();
</script>

<div class="commit">
	<TextArea
		aria-label="Commit message"
		placeholder="Commit message"
		readonly={git.generating}
		bind:value={() => git.message, (value) => (git.message = value ?? "")}
	/>
	<div class="buttons">
		<Button
			disabled={!git.canGenerate}
			onclick={git.generate}
			title="Write the message from the changes"
		>
			{#if git.generating}
				<Icon icon={LoaderCircle} class="size-3.5 animate-spin" />
				Generating
			{:else}
				<Icon icon={Sparkles} class="size-3.5" />
				Generate
			{/if}
		</Button>
		<Button variant="primary" disabled={!git.canCommit} onclick={git.commit}>
			<Icon icon={Check} class="size-3.5" />
			Commit
		</Button>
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
}

.buttons {
	display: grid;
	grid-template-columns: auto 1fr;
	gap: var(--spacing-2);
}
</style>
