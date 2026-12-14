<script lang="ts">
import type { Snippet } from "svelte";
import Icon from "./Icon.svelte";
import type { IconSource } from "./icon-source.ts";

// Why a panel has nothing to show: one centred card with an icon on
// `accentSoft`, a title, a sentence if it needs one and, as children, the
// buttons that lead on.
let {
	icon,
	title,
	text,
	children,
}: {
	icon: IconSource;
	title: string;
	text?: string | undefined;
	children?: Snippet | undefined;
} = $props();
</script>

<div class="card" role="status">
	<span class="icon"><Icon {icon} class="size-4" /></span>
	<strong>{title}</strong>
	{#if text}
		<p>{text}</p>
	{/if}
	{@render children?.()}
</div>

<style>
.card {
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: var(--spacing-2);
	padding: var(--spacing-4);
	text-align: center;
}
.icon {
	display: flex;
	align-items: center;
	justify-content: center;
	width: calc(var(--spacing-control) + var(--spacing-1));
	height: calc(var(--spacing-control) + var(--spacing-1));
	border-radius: var(--radius-control);
	background: var(--color-accent-soft);
	color: var(--color-accent);
}
strong {
	color: var(--color-text);
	font-weight: var(--font-weight-medium);
}
p {
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
</style>
