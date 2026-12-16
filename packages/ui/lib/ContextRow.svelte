<script lang="ts">
import RotateCcw from "@lucide/svelte/icons/rotate-ccw";
import { type Row, rowNotes } from "@yaa/contracts/context-rows";
import IconButton from "./IconButton.svelte";
import Switch from "./Switch.svelte";

// One MCP server or skill in a list of them: where it was found and what
// loads it, the layer its state comes from as a tag, in the accent where
// the list's own layer sets it, a reset to the layer below, and its switch
// (docs/spec/09-mcp-skills.md). `onset` without a value takes the setting
// off. `kept` names the agent of a chat that loads it although it is off.
let {
	row,
	selected = false,
	kept,
	reveal,
	onset,
	onselect,
}: {
	row: Row;
	selected?: boolean;
	kept?: string | undefined;
	// What a link names the row by, to bring it into view.
	reveal?: string;
	onset: (enabled?: boolean) => void;
	onselect?: () => void;
} = $props();

const notes = $derived(rowNotes(row));
</script>

<fieldset
	class={[
		"yaa-row flex min-w-0 items-center gap-3 px-3 py-1.5",
		selected && "yaa-row-selected",
	]}
	aria-label={row.name}
	data-reveal={reveal}
	onfocusin={onselect}
	onpointerdown={onselect}
>
	<div class="min-w-0 flex-1" title={row.sources.join("\n")}>
		<p
			class={[
				"truncate font-mono text-sm",
				!row.switchable
					? "text-text-muted"
					: row.setHere
						? "text-text"
						: "text-text-soft",
			]}
		>
			{row.name}
		</p>
		<p class="truncate text-xs text-text-muted">
			{notes.meta}
			{#if kept !== undefined && !row.enabled}
				· <span class="text-state-attention">loaded anyway</span>
			{:else if notes.keptBy.length > 0 && kept === undefined}
				·
				<span class="text-state-attention"
					>{notes.keptBy.join(", ")} loads it anyway</span
				>
			{/if}
		</p>
	</div>
	{#if row.from !== undefined && row.switchable}
		<span
			class={[
				"inline-flex h-kbd shrink-0 items-center rounded-chip px-1.5 font-mono text-2xs",
				row.setHere
					? "bg-accent-soft text-accent"
					: "border border-border-strong text-text-muted",
			]}
		>
			{row.from}
		</span>
	{/if}
	<span class={["shrink-0", !row.setHere && "invisible"]}>
		<IconButton
			icon={RotateCcw}
			label="Reset to the layer below"
			onclick={() => onset()}
		/>
	</span>
	<span class="flex w-switch shrink-0 justify-end" data-nav-primary>
		{#if row.switchable}
			<Switch checked={row.enabled} label={row.name} onchange={onset} />
		{:else if notes.offIn.length > 0}
			<span class="text-xs whitespace-nowrap text-text-muted"
				>off in {notes.offIn.join(", ")}</span
			>
		{:else}
			<span class="text-xs whitespace-nowrap text-text-muted"
				>loads anyway</span
			>
		{/if}
	</span>
</fieldset>
