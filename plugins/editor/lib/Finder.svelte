<script lang="ts">
import type { Snippet } from "svelte";
import type { FilePreview } from "./file-preview.svelte.ts";
import { keepFocus } from "./keep-focus.svelte.ts";
import PreviewPane from "./PreviewPane.svelte";

// The compact modal for finding something in the worktree: a query across the
// top, results on the left, and a preview of the selected one on the right.
let {
	label,
	text,
	ontext,
	field,
	counter,
	actions,
	preview,
	children,
}: {
	// Names the query field for screen readers and as its placeholder.
	label: string;
	text: string;
	ontext: (text: string) => void;
	// Told the query field, and undefined once it is gone.
	field?: (element: HTMLInputElement | undefined) => void;
	counter: string | undefined;
	actions: Snippet;
	preview: FilePreview;
	children: Snippet;
} = $props();
</script>

<div class="finder" {@attach keepFocus((element) => field?.(element))}>
	<div class="query">
		<span class="prompt" aria-hidden="true">&gt;</span>
		<input
			aria-label={label}
			placeholder={label}
			spellcheck="false"
			autocomplete="off"
			bind:value={() => text, ontext}
		>
		{#if counter !== undefined}
			<span class="counter">{counter}</span>
		{/if}
		<div class="actions">
			{@render actions()}
		</div>
	</div>
	<div class="body">
		<div class="results">
			{@render children()}
		</div>
		<div class="preview">
			<PreviewPane {preview} />
		</div>
	</div>
</div>

<style>
.finder {
	display: flex;
	flex-direction: column;
	width: min(75vw, var(--spacing-finder-width));
	height: min(70vh, var(--spacing-finder-height));
	max-width: 100%;
	max-height: 100%;
	overflow: hidden;
	border: 1px solid var(--color-border-strong);
	border-radius: var(--radius-overlay);
	background: var(--color-overlay);
	box-shadow: var(--shadow-overlay);
}
.query {
	display: flex;
	flex: none;
	align-items: center;
	gap: var(--spacing-2);
	height: var(--spacing-header);
	padding: 0 var(--spacing-1_5) 0 var(--spacing-3);
	border-bottom: 1px solid var(--color-border-strong);
}
.prompt {
	flex: none;
	font-family: var(--font-mono);
	color: var(--color-accent);
}
input {
	flex: 1;
	min-width: 0;
	border: none;
	outline: none;
	background: transparent;
	font-family: var(--font-mono);
	color: var(--color-text);
}
input::placeholder {
	color: var(--color-text-muted);
}
.counter {
	flex: none;
	font-size: var(--text-xs);
	font-variant-numeric: tabular-nums;
	color: var(--color-text-muted);
}
.actions {
	display: flex;
	flex: none;
	align-items: center;
	gap: var(--spacing-0_5);
}
.body {
	display: grid;
	flex: 1;
	min-height: 0;
	grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
	grid-template-rows: minmax(0, 1fr);
}
.results {
	display: flex;
	flex-direction: column;
	min-width: 0;
	min-height: 0;
}
.preview {
	display: flex;
	min-width: 0;
	min-height: 0;
	border-left: 1px solid var(--color-border-strong);
}
@media (max-width: 800px) {
	.finder {
		width: min(
			var(--spacing-palette),
			calc(100vw - 2 * var(--spacing-modal-inset))
		);
	}
	.body {
		grid-template-columns: minmax(0, 1fr);
	}
	.preview {
		display: none;
	}
}
</style>
