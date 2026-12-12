<script lang="ts">
import { Kbd } from "@yaa/ui";

// The keys a view answers to, at its foot.
let { keys }: { keys: readonly { keys: readonly string[]; label: string }[] } =
	$props();
</script>

<footer class="keys">
	{#each keys as key (key.label)}
		{#if key.keys.length > 0}
			<span class="key"><Kbd keys={key.keys} />{key.label}</span>
		{/if}
	{/each}
</footer>

<style>
.keys {
	display: flex;
	flex: none;
	flex-wrap: wrap;
	gap: var(--spacing-1) var(--spacing-4);
	padding: var(--spacing-1_5) var(--spacing-4);
	border-top: 1px solid var(--color-border);
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
.key {
	display: inline-flex;
	align-items: center;
	gap: var(--spacing-1_5);
}
</style>
