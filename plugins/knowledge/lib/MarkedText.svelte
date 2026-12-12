<script lang="ts">
import type { Marked } from "@yaa/contracts/kb";
import { segments } from "../format.ts";

let { marked }: { marked: Marked } = $props();
</script>

{#each segments(marked) as part, index (index)}
	{#if part.marked}
		<mark>{part.text}</mark>
	{:else}
		{part.text}
	{/if}
{/each}

<style>
mark {
	border-radius: var(--radius-chip);
	background: var(--color-accent-soft);
	color: var(--color-accent);
}
</style>
