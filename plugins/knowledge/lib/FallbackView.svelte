<script lang="ts">
import { ExternalLink } from "@lucide/svelte";
import type { DocumentContent } from "@yaa/contracts/kb";
import { Button } from "@yaa/ui";
import { byteSize, homePath } from "../format.ts";
import { documentName } from "../table.ts";
import TextView from "./TextView.svelte";

// A file yaa has no viewer for: the file, a button to open it in its app,
// and the text the knowledge base read from it.
let { content, onopen }: { content: DocumentContent; onopen: () => void } =
	$props();
const document = $derived(content.document);
const extension = $derived(
	(document.fileName ?? "").split(".").at(-1)?.toUpperCase() ?? "",
);
</script>

<div class="fallback">
	<div class="card">
		<span class="badge">{extension}</span>
		<span class="text">
			<span class="name">{documentName(document)}</span>
			<span class="meta"
				>{byteSize(document.bytes)}{document.sourceUri === null
					? ""
					: ` · ${homePath(document.sourceUri)}`}</span
			>
		</span>
		<Button size="small" onclick={onopen}
			><ExternalLink size={12} />Open</Button
		>
	</div>
	<p class="note">
		No viewer for .{extension.toLowerCase()} · showing extracted text
	</p>
	<TextView blocks={content.blocks} empty="No text" />
</div>

<style>
.fallback {
	display: flex;
	flex: 1;
	flex-direction: column;
	min-height: 0;
}
.card {
	display: flex;
	align-items: center;
	gap: var(--spacing-3);
	margin: var(--spacing-4) var(--spacing-4) var(--spacing-2);
	padding: var(--spacing-3);
	border: 1px solid var(--color-border);
	border-radius: var(--radius-overlay);
	background: var(--color-menu);
}
.badge {
	display: grid;
	flex: none;
	place-items: center;
	width: calc(var(--spacing-file-card) * 0.84);
	height: var(--spacing-file-card);
	border: 1px solid var(--color-border-strong);
	border-radius: var(--radius-chip);
	background: var(--color-raised);
	color: var(--color-tone-blue);
	font-family: var(--font-mono);
	font-size: var(--text-2xs);
	font-weight: var(--font-weight-semibold);
}
.text {
	display: flex;
	flex: 1;
	flex-direction: column;
	min-width: 0;
}
.name {
	font-weight: var(--font-weight-medium);
}
.meta {
	overflow: hidden;
	color: var(--color-text-muted);
	font-size: var(--text-xs);
	text-overflow: ellipsis;
	white-space: nowrap;
}
.note {
	margin: 0 var(--spacing-4);
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
</style>
