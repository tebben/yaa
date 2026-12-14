<script lang="ts">
import { Info } from "@lucide/svelte";
import type { Space } from "@yaa/contracts/kb";
import { Checkbox } from "@yaa/ui";
import { readerName, readerNote } from "../format.ts";
import type { Knowledge } from "./knowledge.svelte.ts";
import PrivacyChoice from "./PrivacyChoice.svelte";
import SettingsBlock from "./SettingsBlock.svelte";

// Who reads a space: only the user, or the user and the readers ticked:
// each project's agents (a project's own space is always read by its own),
// each bot, and yaa-kb's MCP clients. All of them ask through MCP; this
// list decides which spaces each one sees.
let { knowledge, space }: { knowledge: Knowledge; space: Space } = $props();
</script>

<SettingsBlock title={`Who reads ${space.name}`}>
	<PrivacyChoice
		value={space.privacy}
		name={space.name}
		onchange={(privacy) => void knowledge.updateSpace(space.id, { privacy })}
	>
		{#snippet readers()}
			{#if space.kind === "project"}
				<p class="row own">Agents in {space.name} always read it.</p>
			{/if}
			{#each knowledge.readers as reader (reader.principal)}
				<label class="row">
					<Checkbox
						checked={reader.granted}
						label={`${readerName(reader)} read ${space.name}`}
						onchange={(on) =>
							void knowledge.grant(space.id, reader.principal, on)}
					/>
					<span class="text">
						<span class="name">{readerName(reader)}</span>
						<span class="note">{readerNote(reader)}</span>
					</span>
				</label>
			{/each}
			<p class="row explain">
				<Info size={14} />
				<span
					>Every reader asks through MCP: yaa's agents through yaa's own MCP
					server, other apps through <code>yaa-kb mcp</code>. MCP is the door;
					this list decides which spaces each one sees. Plugins you allowed are
					listed below Processing.</span
				>
			</p>
		{/snippet}
	</PrivacyChoice>
</SettingsBlock>

<style>
.row {
	display: flex;
	align-items: flex-start;
	gap: var(--spacing-3);
	margin: 0;
	padding: var(--spacing-2_5) var(--spacing-3);
	border-bottom: 1px solid var(--color-border);
	font-size: var(--text-sm);
}
label.row {
	cursor: pointer;
}
label.row:hover {
	background: var(--color-hover);
}
.text {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-0_5);
}
.note,
.own {
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
.explain {
	border-bottom: none;
	color: var(--color-text-soft);
	font-size: var(--text-xs);
}
.explain :global(svg) {
	flex: none;
	margin-top: var(--spacing-0_5);
}
code {
	font-family: var(--font-mono);
}
</style>
