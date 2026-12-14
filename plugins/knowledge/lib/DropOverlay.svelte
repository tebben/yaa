<script lang="ts">
import { FileUp } from "@lucide/svelte";

// What dropping files on a space does: they upload to it.
let { name, count }: { name: string; count: number } = $props();
</script>

<div class="overlay" aria-hidden="true">
	<FileUp size={32} strokeWidth={1.6} />
	<div class="title">
		Upload {count === 1 ? "1 file" : `${count} files`} to {name}
	</div>
</div>

<style>
.overlay {
	position: absolute;
	inset: var(--spacing-1);
	z-index: 4;
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	gap: var(--spacing-2);
	border: 2px dashed var(--color-accent);
	border-radius: var(--radius-panel);
	background: color-mix(in oklab, var(--color-accent-soft) 86%, transparent);
	color: var(--color-text);
	pointer-events: none;
}
.title {
	font-size: var(--text-title);
	font-weight: var(--font-weight-semibold);
}
</style>
