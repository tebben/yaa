<script lang="ts">
import { CircleX, LoaderCircle } from "@lucide/svelte";
import { shortDate } from "../format.ts";
import { kindIcon } from "./kind-icon.ts";
import type { Knowledge } from "./knowledge.svelte.ts";

// The documents added last to the open space, with their state.
let { knowledge }: { knowledge: Knowledge } = $props();

const RECENT = 6;
const recent = $derived(knowledge.documents.slice(0, RECENT));
const now = Date.now();
</script>

{#if recent.length > 0}
	<ul class="recent">
		{#each recent as document (document.id)}
			{@const Kind = kindIcon(document.kind)}
			<li>
				<button
					type="button"
					class="doc"
					onclick={() => knowledge.openDocument(document.id)}
				>
					<Kind size={14} />
					<span class="title">{document.title}</span>
					{#if document.status === "processing"}
						<span class="state running"
							><LoaderCircle size={13} /> processing</span
						>
					{:else if document.status === "failed"}
						<span class="state failed"><CircleX size={13} /> failed</span>
					{:else}
						<span class="state">{shortDate(document.addedAt, now)}</span>
					{/if}
				</button>
			</li>
		{/each}
	</ul>
{:else}
	<p class="empty">
		Nothing here yet. Drop files here, or use Add to bring in files, a folder or
		a project's issues.
	</p>
{/if}

<style>
.recent {
	margin: 0;
	padding: 0;
	overflow: hidden;
	border: 1px solid var(--color-border);
	border-radius: var(--radius-control);
	background: var(--color-menu);
	list-style: none;
}
.recent li + li {
	border-top: 1px solid var(--color-border);
}
.doc {
	display: flex;
	align-items: center;
	gap: var(--spacing-2);
	width: 100%;
	padding: var(--spacing-2) var(--spacing-3);
	color: var(--color-text-soft);
	font-size: var(--text-sm);
	text-align: left;
}
.doc:hover {
	background: var(--color-hover);
}
.title {
	flex: 1;
	min-width: 0;
	overflow: hidden;
	color: var(--color-text);
	text-overflow: ellipsis;
	white-space: nowrap;
}
.state {
	display: inline-flex;
	align-items: center;
	gap: var(--spacing-1);
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
.running {
	color: var(--color-state-running);
}
.failed {
	color: var(--color-state-error);
}
.empty {
	margin: 0;
	color: var(--color-text-muted);
	font-size: var(--text-sm);
}
</style>
