<script lang="ts">
import { Kbd } from "@yaa/ui";

// The editor's keys, named at its foot.
const KEYS: readonly { keys: readonly string[]; label: string }[] = [
	{ keys: ["A"], label: "add step" },
	{ keys: ["C"], label: "connect" },
	{ keys: ["Enter"], label: "settings" },
	{ keys: ["D"], label: "delete" },
	{ keys: ["T"], label: "test from here" },
	{ keys: ["Ctrl", "G"], label: "describe a change" },
	{ keys: ["Ctrl", "S"], label: "save" },
	{ keys: ["Ctrl", "Z"], label: "undo" },
];
</script>

<footer class="keys">
	{#each KEYS as { keys, label } (label)}
		<span class="key"><Kbd {keys} /> {label}</span>
	{/each}
</footer>

<style>
.keys {
	display: flex;
	flex: none;
	flex-wrap: wrap;
	align-items: center;
	gap: var(--spacing-1) var(--spacing-4);
	min-height: var(--spacing-footer);
	padding: var(--spacing-1) var(--spacing-4);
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
