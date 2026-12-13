<script lang="ts">
import { CircleAlert } from "@lucide/svelte";
import { stepKind } from "../step-kinds.ts";
import type { Editor } from "./editor.svelte.ts";

// The workflow as a list, in the order a run goes: every edit the canvas
// makes, the keys make here on the selected row.
let { editor }: { editor: Editor } = $props();
const steps = $derived(editor.working?.steps ?? {});
</script>

<nav class="outline" aria-label="Steps">
	<h2 class="heading">Steps</h2>
	<ul class="rows">
		{#each editor.rows as row, index (row.kind === "step"
			? row.id
			: `${row.from}:${row.label}:${index}`)}
			{#if row.kind === "port"}
				<li class="port" style="--depth: {row.depth}">{row.label}</li>
			{:else}
				{@const step = steps[row.id]}
				{#if step}
					{@const kind = stepKind(step, editor.catalog)}
					<li>
						<button
							type="button"
							class="row"
							class:selected={editor.selected === row.id}
							style="--depth: {row.depth}"
							onclick={() => editor.select(row.id)}
						>
							<span class="number">{row.depth === 0 ? row.number : ""}</span>
							<kind.icon size={14} />
							<span class="title">{step.title ?? kind.label}</span>
							{#if editor.problemsOf(row.id).length > 0}
								<span class="problem"><CircleAlert size={12} /></span>
							{/if}
						</button>
					</li>
				{/if}
			{/if}
		{:else}
			<li class="empty">No steps yet. Press a to add one.</li>
		{/each}
	</ul>
</nav>

<style>
.outline {
	display: flex;
	flex-direction: column;
	min-height: 0;
	padding: var(--spacing-3) 0;
	overflow-y: auto;
	border-right: 1px solid var(--color-border);
}
.heading {
	margin: 0 0 var(--spacing-1);
	padding: 0 var(--spacing-3);
	color: var(--color-text-muted);
	font-size: var(--text-2xs);
	font-weight: var(--font-weight-semibold);
	letter-spacing: 0.05em;
	text-transform: uppercase;
}
.rows {
	margin: 0;
	padding: 0;
	list-style: none;
}
.row {
	display: flex;
	align-items: center;
	gap: var(--spacing-2);
	width: 100%;
	height: var(--spacing-row);
	padding: 0 var(--spacing-3) 0
		calc(var(--spacing-3) + var(--depth) * var(--spacing-4));
	border: none;
	background: none;
	color: var(--color-text-soft);
	font-size: var(--text-sm);
	text-align: left;
	cursor: pointer;
}
.row:hover {
	background: var(--color-hover);
}
.row.selected {
	background: var(--color-selection);
	color: var(--color-text);
}
.number {
	width: var(--spacing-3);
	color: var(--color-text-muted);
	font-size: var(--text-xs);
	font-variant-numeric: tabular-nums;
}
.title {
	flex: 1;
	min-width: 0;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}
.problem {
	display: flex;
	color: var(--color-state-error);
}
.port {
	padding: var(--spacing-1) var(--spacing-3) 0
		calc(var(--spacing-3) + var(--depth) * var(--spacing-4) + var(--spacing-4));
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
.empty {
	padding: var(--spacing-2) var(--spacing-3);
	color: var(--color-text-muted);
	font-size: var(--text-sm);
}
</style>
