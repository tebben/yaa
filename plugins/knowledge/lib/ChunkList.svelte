<script lang="ts">
import { Check } from "@lucide/svelte";
import type { DocumentChunk } from "@yaa/contracts/kb";
import { pageLabel } from "../format.ts";

// A document's passages as the knowledge base stores them: where each sits,
// the context header embedded before its text, and whether it has a vector.
let { chunks }: { chunks: readonly DocumentChunk[] | undefined } = $props();
</script>

{#if chunks === undefined}
	<p class="empty">Reading the passages…</p>
{:else}
	<ol class="chunks">
		{#each chunks as chunk (chunk.ord)}
			<li class="chunk">
				<div class="head">
					<span class="ord">#{chunk.ord + 1}</span>
					<span class="where"
						>{[
							pageLabel(chunk.pageFrom, chunk.pageTo),
							chunk.headingPath.join(" › "),
						]
							.filter((part) => part !== "")
							.join(" · ")}</span
					>
					<span class="vector" class:on={chunk.embedded}>
						{#if chunk.embedded}
							<Check size={12} /> embedded
						{:else}
							keywords only
						{/if}
					</span>
				</div>
				<p class="context">{chunk.context}</p>
				<p class="text">{chunk.text}</p>
			</li>
		{:else}
			<li class="empty">No passages yet.</li>
		{/each}
	</ol>
{/if}

<style>
.chunks {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-2);
	margin: 0;
	padding: 0;
	list-style: none;
}
.chunk {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-1);
	padding: var(--spacing-2_5) var(--spacing-3_5);
	border: 1px solid var(--color-border);
	border-radius: var(--radius-control);
	background: var(--color-menu);
}
.head {
	display: flex;
	align-items: center;
	gap: var(--spacing-2);
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
.ord {
	color: var(--color-text);
	font-variant-numeric: tabular-nums;
}
.where {
	flex: 1;
	min-width: 0;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}
.vector {
	display: inline-flex;
	align-items: center;
	gap: var(--spacing-1);
}
.vector.on {
	color: var(--color-state-done);
}
.context {
	margin: 0;
	color: var(--color-text-muted);
	font-family: var(--font-mono);
	font-size: var(--text-xs);
	white-space: pre-wrap;
}
.text {
	margin: 0;
	color: var(--color-text-soft);
	font-size: var(--text-sm);
	line-height: var(--leading-prose);
	white-space: pre-wrap;
}
.empty {
	margin: 0;
	color: var(--color-text-muted);
	font-size: var(--text-sm);
}
</style>
