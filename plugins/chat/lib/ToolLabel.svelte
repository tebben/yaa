<script lang="ts">
import { splitCommand, toolFace } from "./activity.ts";
import ToolTitle from "./ToolTitle.svelte";
import type { TranscriptItem } from "./transcript.ts";
import type { TranscriptView } from "./transcript-view.svelte.ts";

// What a tool call is, as far as the agent says: a skill by its name, a
// review tool by what it did to which finding, an MCP tool beside its server, a search by its query, a command; anything else by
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
{:else if face.type === "review"}
	{@const { verb, subject, finding } = face.call}
	<span class="tag">review</span>
	{verb}
	{#if finding !== undefined}
		<button type="button" onclick={() => view.openFinding(finding)}>
			{view.findingTitle(finding) ?? subject}
		</button>
	{:else if subject !== undefined}
		<strong>{subject}</strong>
	{/if}
{:else if face.type === "mcp"}
	<span class="tag">{face.server}</span>
	{face.tool}
{:else if face.type === "search" && face.query !== undefined}
	{running ? "Searching" : "Searched"} <code>{face.query}</code>
{:else if face.type === "execute"}
	{@const parts = splitCommand(face.command)}
	{running ? "Running" : "Ran"}
	<code
		><span class="cmd">{parts.head}</span>{#if parts.args}
			{" "}<span class="args">{parts.args}</span>
		{/if}</code
	>
{:else}
	<ToolTitle {item} {view} />
{/if}

<style>
strong {
	color: var(--color-text);
	font-weight: var(--font-weight-medium);
}

button {
	color: var(--color-text);
	font-weight: var(--font-weight-medium);
	outline-color: var(--color-focus);
}

button:hover {
	text-decoration: underline;
}

code {
	padding: 1px var(--spacing-1_5);
	border-radius: var(--radius-chip);
	background: var(--color-raised);
	font-family: var(--font-mono);
}

.cmd {
	color: var(--color-text);
}

.args {
	color: var(--color-text-muted);
}

.tag {
	padding: 0 var(--spacing-1);
	border: 1px solid var(--color-border-strong);
	border-radius: var(--radius-chip);
	color: var(--color-tone-cyan);
	font-family: var(--font-mono);
	font-size: var(--text-xs);
}
</style>
