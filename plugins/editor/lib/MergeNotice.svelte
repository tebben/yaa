<script lang="ts">
import { Button } from "@yaa/ui";
import type { Merge } from "./merge.svelte.ts";

// For a conflict without two texts to merge, the choice between the sides;
// and for a file that has no conflict any more, that it is settled.
let { merge, onopen }: { merge: Merge; onopen: () => void } = $props();
</script>

{#if merge.file && !merge.file.change}
	<div class="notice" role="status">
		<p>This file has no conflict any more.</p>
		<Button onclick={onopen}>Open the file</Button>
	</div>
{:else if merge.file && !merge.mergeable}
	{@const { sides, texts, path } = merge.file}
	<div class="notice">
		<p>{path}: {merge.note}. There is no text to merge: choose a side.</p>
		{#each ["current", "incoming"] as const as side (side)}
			<Button disabled={merge.busy} onclick={() => merge.keepSide(side)}>
				{texts[side] === undefined
					? `Take ${sides[side]}`
					: `Keep ${sides[side]}'s file`}
			</Button>
		{/each}
		<Button variant="ghost" onclick={onopen}>Open</Button>
	</div>
{/if}

<style>
.notice {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: var(--spacing-1_5);
	padding: var(--spacing-3);
	border-bottom: 1px solid var(--color-border);
	font-size: var(--text-sm);
}

p {
	/* On a line of its own, above the buttons. */
	flex-basis: 100%;
	overflow-wrap: anywhere;
}
</style>
