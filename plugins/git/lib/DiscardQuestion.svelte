<script lang="ts">
import { Button } from "@yaa/ui";
import type { Attachment } from "svelte/attachments";
import type { GitPanelController } from "./git-panel.svelte.ts";

// The question before changes are thrown away.
let { git }: { git: GitPanelController } = $props();

const focus: Attachment<HTMLElement> = (node) => {
	node.querySelector("button")?.focus({ focusVisible: true });
};
</script>

{#if git.confirm}
	<div role="alertdialog" aria-label="Discard changes" {@attach focus}>
		<p>
			Discard {git.confirm.section} changes to {git.confirm.paths.join(", ")}?
		</p>
		<Button onclick={git.discard}>Discard</Button>
		<Button onclick={git.cancelDiscard}>Cancel</Button>
	</div>
{/if}
