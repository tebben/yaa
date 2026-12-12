<script lang="ts">
import { Upload } from "@lucide/svelte";

// Shown over a space while files are dragged onto it.
let { name }: { name: string } = $props();
</script>

<div class="drop" aria-hidden="true">
	<Upload size={20} />
	<span>Drop to add to {name}</span>
	<span class="hint"
		>They are copied in; the originals stay where they are.</span
	>
</div>

<style>
.drop {
	position: absolute;
	inset: var(--spacing-2);
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	gap: var(--spacing-1_5);
	border: 1px dashed var(--color-focus);
	border-radius: var(--radius-panel);
	background: var(--color-surface);
	color: var(--color-text);
	pointer-events: none;
}
.hint {
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
</style>
