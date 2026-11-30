<script lang="ts">
import { Pane } from "@yaa/ui";
import type { Snippet } from "svelte";
import type { FilePreview } from "./file-preview.svelte.ts";
import { keepFocus } from "./keep-focus.svelte.ts";
import PreviewPane from "./PreviewPane.svelte";

// The popup for finding something in the worktree: a query over the list of
// what it found, beside a preview of the selected one.
let {
	title,
	label,
	text,
	ontext,
	field,
	counter,
	actions,
	preview,
	children,
}: {
	title: string;
	// Names the query field for screen readers.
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
	<Pane {title} {actions}>
		<div class="query">
			<span class="prompt" aria-hidden="true">&gt;</span>
			<input
				aria-label={label}
				spellcheck="false"
				autocomplete="off"
				bind:value={() => text, ontext}
			>
			{#if counter !== undefined}
				<span class="counter">{counter}</span>
			{/if}
		</div>
		{@render children()}
	</Pane>
	<PreviewPane {preview} />
</div>

<style>
.finder {
	display: grid;
	flex: 1;
	grid-template-columns: repeat(2, minmax(0, 1fr));
	grid-template-rows: minmax(0, 1fr);
	gap: var(--spacing-panel-gap);
}

.query {
	display: flex;
	flex: none;
	align-items: center;
	gap: var(--spacing-2);
	padding: 0 var(--spacing-3);
	border-bottom: 1px solid var(--color-border);
}

.prompt {
	font-family: var(--font-mono);
	color: var(--color-accent);
}

input {
	flex: 1;
	min-width: 0;
	padding: var(--spacing-2) 0;
	border: none;
	outline: none;
	background: transparent;
	font-family: var(--font-mono);
	color: var(--color-text);
}

.counter {
	font-size: var(--text-sm);
	color: var(--color-text-muted);
}
</style>
