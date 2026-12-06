<script lang="ts">
// Lines added and removed; nothing for a count that is not known, as for a
// binary file.
let {
	added,
	removed,
}: {
	added?: number | null | undefined;
	removed?: number | null | undefined;
} = $props();
</script>

{#if added}
	<span class="added">+{added}</span>
{/if}
{#if removed}
	<span class="removed">−{removed}</span>
{/if}

<style>
span {
	flex: none;
	font-size: var(--text-xs);
	font-variant-numeric: tabular-nums;
}

.added {
	color: var(--color-state-done);
}

.removed {
	color: var(--color-state-error);
}
</style>
