<script lang="ts">
import ChevronDown from "@lucide/svelte/icons/chevron-down";
import ChevronRight from "@lucide/svelte/icons/chevron-right";
import Minus from "@lucide/svelte/icons/minus";
import Plus from "@lucide/svelte/icons/plus";
import Undo from "@lucide/svelte/icons/undo-2";
import type { GitSection } from "@yaa/contracts/worktree-files";
import { Icon, IconButton } from "@yaa/ui";
import type { Snippet } from "svelte";
import ChangeRow from "./ChangeRow.svelte";
import type { GitPanelController } from "./git-panel.svelte.ts";

// The changes of one section, staged or unstaged, under a heading that folds
// them. `actions` go before the section's own.
let {
	git,
	section,
	title,
	actions,
}: {
	git: GitPanelController;
	section: GitSection;
	title: string;
	actions?: Snippet | undefined;
} = $props();
const open = $derived(git.isOpen(section));
const count = $derived(git.count(section));
</script>

<section aria-label={`${title} changes`}>
	<div class="header">
		<h3>
			<button
				type="button"
				aria-expanded={open}
				onclick={() => git.toggleSection(section)}
			>
				<Icon icon={open ? ChevronDown : ChevronRight} class="size-3.5" />
				{title}
			</button>
		</h3>
		<span class="actions">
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
		</span>
		<span class="count">{count}</span>
	</div>
	{#if open}
		<ul>
			{#each git.rows(section) as row (row.path)}
				<li><ChangeRow {git} {section} {row} /></li>
			{/each}
		</ul>
	{/if}
</section>

<style>
.header {
	position: sticky;
	top: 0;
	z-index: 1;
	display: flex;
	align-items: center;
	gap: var(--spacing-1);
	height: var(--spacing-control);
	padding-right: var(--spacing-3);
	padding-left: var(--spacing-3);
	background: var(--color-surface);
}

h3 {
	flex: 1;
	min-width: 0;
}

h3 button {
	display: flex;
	align-items: center;
	gap: var(--spacing-1_5);
	width: 100%;
	overflow: hidden;
	color: var(--color-text-soft);
	font-size: var(--text-xs);
	font-weight: var(--font-weight-medium);
	text-transform: uppercase;
	white-space: nowrap;
	outline-color: var(--color-focus);
}

.actions {
	display: none;
	gap: var(--spacing-0_5);
}

.header:hover .actions,
.header:focus-within .actions {
	display: flex;
}

.count {
	flex: none;
	min-width: var(--spacing-3_5);
	color: var(--color-text-muted);
	font-size: var(--text-xs);
	text-align: center;
}
</style>
