<script lang="ts">
import X from "@lucide/svelte/icons/x";
import Icon from "./Icon.svelte";

// One of an issue's labels as a `pressed` chip, with a button that removes it
// when it can be removed.
let {
	name,
	disabled = false,
	onremove,
}: { name: string; disabled?: boolean; onremove?: () => void } = $props();
</script>

<span class={["label", onremove === undefined && "fixed"]}>
	{name}
	{#if onremove !== undefined}
		<button
			type="button"
			aria-label={`Remove the label ${name}`}
			{disabled}
			onclick={onremove}
		>
			<Icon icon={X} class="size-3" />
		</button>
	{/if}
</span>

<style>
.label {
	display: inline-flex;
	align-items: center;
	gap: var(--spacing-0_5);
	padding: 0 var(--spacing-1) 0 var(--spacing-2);
	border-radius: 9px;
	background: var(--color-pressed);
	color: var(--color-text-soft);
	font-size: var(--text-xs);
	line-height: 18px;
}
.fixed {
	padding-right: var(--spacing-2);
}
.label button {
	display: flex;
	border-radius: 9px;
	color: var(--color-text-muted);
	outline-color: var(--color-focus);
}
.label button:hover {
	color: var(--color-text);
}
</style>
