<script lang="ts">
import Archive from "@lucide/svelte/icons/archive";
import Minus from "@lucide/svelte/icons/minus";
import Plus from "@lucide/svelte/icons/plus";
import Undo from "@lucide/svelte/icons/undo-2";
import type { GitSection } from "@yaa/contracts/worktree-files";
import { IconButton } from "@yaa/ui";
import { VirtualRows } from "@yaa/ui/scroll";
import type { Snippet } from "svelte";
import ChangeRow from "./ChangeRow.svelte";
import type { GitPanelController } from "./git-panel.svelte.ts";
import SectionHeader from "./SectionHeader.svelte";

// The changes of one section, staged or unstaged, under a heading that folds
// them. `actions` go before the section's own.
let {
	git,
	section,
	title,
	actions,
	top = 0,
	bottom = 0,
	stacked = true,
}: {
	git: GitPanelController;
	section: GitSection;
	title: string;
	actions?: Snippet | undefined;
	top?: number;
	bottom?: number;
	stacked?: boolean;
} = $props();
const open = $derived(git.isOpen(section));
const count = $derived(git.count(section));
const rows = $derived(git.rows(section));
</script>

{#snippet buttons()}
	{@render actions?.()}
	{#if section === "staged"}
		<IconButton
			size="row"
			icon={Minus}
			label="Unstage all"
			disabled={git.busy || count === 0}
			onclick={git.unstageAll}
		/>
	{:else}
		<IconButton
			size="row"
			icon={Archive}
			label="Stash all changes, named by the typed message"
			shortcut={git.keysFor("git.stash")}
			disabled={git.repo.busy || !git.hasChanges}
			onclick={git.stash}
		/>
		<IconButton
			size="row"
			icon={Undo}
			label="Discard all unstaged changes"
			disabled={git.busy || count === 0}
			onclick={() => git.askDiscardAll(section)}
		/>
		<IconButton
			size="row"
			icon={Plus}
			label="Stage all"
			disabled={git.busy || count === 0}
			onclick={git.stageAll}
		/>
	{/if}
{/snippet}

<section
	aria-label={title}
	style:--scroll-top={`calc(${top + 1} * var(--spacing-control))`}
	style:--scroll-bottom={`calc(${bottom} * var(--spacing-control))`}
>
	<SectionHeader
		{section}
		{title}
		{count}
		{open}
		{top}
		{bottom}
		{stacked}
		ontoggle={() => git.toggleSection(section)}
		actions={buttons}
	/>
	{#if open && git.scroller}
		<VirtualRows
			{rows}
			key={(row) => row.path}
			scroller={git.scroller}
			keep={git.kept(section, rows)}
			onhandle={git.attachVirtual(section)}
		>
			{#snippet row(row)}
				<ChangeRow {git} {section} {row} />
			{/snippet}
		</VirtualRows>
		{#if rows.length > 0}
			<div class="tail" aria-hidden="true"></div>
		{/if}
	{/if}
</section>

<style>
section {
	display: contents;
}

.tail {
	height: var(--spacing-2);
}
</style>
