<script lang="ts">
import { toolFace } from "./activity.ts";
import ToolTitle from "./ToolTitle.svelte";
import type { TranscriptItem } from "./transcript.ts";
import type { TranscriptView } from "./transcript-view.svelte.ts";

// What a tool call is, as far as the agent says: a skill by its name, an MCP
// tool beside its server, a search by its query, a command; anything else by
// the agent's own title, with the file it works on as a link.
let {
	item,
	view,
	running,
}: {
	item: Extract<TranscriptItem, { kind: "tool" }>;
	view: TranscriptView;
	running: boolean;
} = $props();

const face = $derived(toolFace(item));
</script>

{#if face.type === "skill"}
	Skill <strong>{face.name}</strong>
{:else if face.type === "mcp"}
	<span class="tag">{face.server}</span>
	{face.tool}
{:else if face.type === "search" && face.query !== undefined}
	{running ? "Searching" : "Searched"} <code>{face.query}</code>
{:else if face.type === "execute"}
	{running ? "Running" : "Ran"} <code>{face.command}</code>
{:else}
	<ToolTitle {item} {view} />
{/if}

<style>
strong {
	color: var(--color-text);
	font-weight: var(--font-weight-medium);
}

code {
	padding: var(--spacing-0_5);
	border-radius: var(--radius-chip);
	background: var(--color-raised);
	font-family: var(--font-mono);
}

.tag {
	padding: 0 var(--spacing-1);
	border: 1px solid var(--color-border-strong);
	border-radius: var(--radius-chip);
	color: var(--color-tone-cyan);
	font-family: var(--font-mono);
	font-size: var(--text-3xs);
}
</style>
