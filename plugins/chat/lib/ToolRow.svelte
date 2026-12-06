<script lang="ts">
import ChevronDown from "@lucide/svelte/icons/chevron-down";
import ChevronRight from "@lucide/svelte/icons/chevron-right";
import LoaderCircle from "@lucide/svelte/icons/loader-circle";
import Plug from "@lucide/svelte/icons/plug";
import Sparkles from "@lucide/svelte/icons/sparkles";
import { Icon } from "@yaa/ui";
import { changeSize, toolFace, toolState } from "./activity.ts";
import ToolDetails from "./ToolDetails.svelte";
import ToolLabel from "./ToolLabel.svelte";
import { toolIcons } from "./tool-icons.ts";
import type { TranscriptItem } from "./transcript.ts";
import type { TranscriptView } from "./transcript-view.svelte.ts";

// A tool call as a row: what it is, from what the agent says of it, how long
// it took, and on request its output. A change to a file shows its size and
// opens as a diff; a failed call opens at once.
let {
	item,
	view,
	active = false,
}: {
	item: Extract<TranscriptItem, { kind: "tool" }>;
	view: TranscriptView;
	// Whether the agent still works on the group this row is in.
	active?: boolean;
} = $props();

const face = $derived(toolFace(item));
const state = $derived(toolState(item, active));
const diffs = $derived(item.output.some((output) => output.type === "diff"));
const failed = $derived(item.status === "failed");
const open = $derived(view.isOpen(item.key, failed));
const expandable = $derived(
	diffs || item.output.some((output) => output.type === "text"),
);
const changed = $derived(changeSize(item));
</script>

<div class="tool">
	<div class="row">
		{#if state.running}
			<LoaderCircle class="spin" aria-hidden="true" />
		{:else if face.type === "mcp"}
			<Icon icon={Plug} />
		{:else if face.type === "skill"}
			<Icon icon={Sparkles} />
		{:else}
			<Icon icon={toolIcons[item.tool]} />
		{/if}
		<span class="label"
			><ToolLabel {item} {view} running={state.running} /></span
		>
		{#if diffs}
			<span class="meta">
				<span class="added">+{changed.added}</span>
				<span class="removed">−{changed.removed}</span>
			</span>
		{/if}
		{#if state.took}
			<span class="meta took">{state.took}</span>
		{/if}
		{#if state.note}
			<span class={["meta", item.status]}>{state.note}</span>
		{/if}
		<span class="chevron">
			{#if expandable}
				<button
					type="button"
					data-nav
					aria-expanded={open}
					aria-label={`Details of ${item.title}`}
					onclick={() => view.toggle(item.key, failed)}
				>
					<Icon icon={open ? ChevronDown : ChevronRight} />
				</button>
			{/if}
		</span>
	</div>
	{#if open}
		<ToolDetails output={item.output} {view} />
	{/if}
</div>

<style>
.tool {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-1);
}

.row {
	display: flex;
	align-items: center;
	gap: var(--spacing-2);
	min-height: var(--spacing-row);
	color: var(--color-text-soft);
	font-size: var(--text-sm);
}

.row :global(svg) {
	flex: none;
	width: var(--spacing-3_5);
	height: var(--spacing-3_5);
}

.row > :global(svg) {
	color: var(--color-text-muted);
}

.label {
	flex: 1;
	min-width: 0;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.meta {
	flex: none;
	color: var(--color-text-muted);
	font-family: var(--font-mono);
	font-size: var(--text-xs);
	font-variant-numeric: tabular-nums;
}

.took {
	min-width: 3ch;
	text-align: right;
}

.added {
	color: var(--color-state-done);
}

.removed,
.failed {
	color: var(--color-state-error);
}

.row :global(.spin) {
	color: var(--color-state-running);
	animation: spin 1s linear infinite;
}

@keyframes spin {
	to {
		transform: rotate(1turn);
	}
}

@media (prefers-reduced-motion: reduce) {
	.row :global(.spin) {
		animation: none;
	}
}

.chevron {
	display: flex;
	flex: none;
	align-items: center;
	justify-content: center;
	width: var(--spacing-4);
	height: var(--spacing-4);
}

button {
	display: flex;
	align-items: center;
	justify-content: center;
	width: 100%;
	height: 100%;
	color: var(--color-text-muted);
	outline-color: var(--color-focus);
}

button:hover {
	color: var(--color-text);
}
</style>
