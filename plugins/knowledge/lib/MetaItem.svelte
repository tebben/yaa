<script lang="ts">
import type { Component } from "svelte";

let {
	icon: Icon,
	text,
	first = false,
}: {
	icon: Component<{ size?: number }>;
	text: string;
	first?: boolean;
} = $props();
</script>

{#if !first}
	<span class="dot" aria-hidden="true">·</span>
{/if}
<span class="item"><Icon size={12} />{text}</span>

<style>
.dot {
	color: var(--color-border-strong);
}
.item {
	display: inline-flex;
	align-items: center;
	gap: var(--spacing-1);
	overflow: hidden;
	text-overflow: ellipsis;
}
</style>
