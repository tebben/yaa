<script lang="ts">
import Minus from "@lucide/svelte/icons/minus";
import Plus from "@lucide/svelte/icons/plus";
import Trash from "@lucide/svelte/icons/trash-2";
import type { GitSection } from "@yaa/contracts/worktree-files";
import { IconButton } from "@yaa/ui";
import type { GitPanelController } from "./git-panel.svelte.ts";

// The changes of one section, staged or unstaged.
let {
	git,
	section,
	title,
}: { git: GitPanelController; section: GitSection; title: string } = $props();
const statusNames = {
	modified: "M",
	added: "A",
	deleted: "D",
	renamed: "R",
	copied: "C",
	typeChanged: "T",
	untracked: "U",
	unmerged: "!",
} as const;
const move = $derived(section === "staged" ? "Unstage" : "Stage");
</script>

<section aria-label={`${title} changes`}>
	<h3>{title} {git.count(section)}</h3>
	{#each git.rows(section) as row (row.path)}
		{@const status = row.folder
			? undefined
			: git.changes.find((item) => item.path === row.path)?.[section]}
		<div class="row" style:--depth={row.depth}>
			<button
				class={["path", { folder: row.folder }]}
				type="button"
				title={row.path}
				data-section={section}
				data-path={row.path}
				onclick={(event) => {
					if (!row.folder) git.open(section, row.path, event.detail === 0);
				}}
				ondblclick={() => {
					if (!row.folder) git.open(section, row.path, true, true);
				}}
			>
				{row.label}
			</button>
			<span class="status">{status ? statusNames[status] : ""}</span>
			<IconButton
				icon={section === "staged" ? Minus : Plus}
				label={`${move} ${row.path}`}
				disabled={git.busy}
				onclick={() =>
					section === "staged" ? git.unstage(row.paths) : git.stage(row.paths)}
			/>
			<IconButton
				icon={Trash}
				label={`Discard ${section} changes to ${row.path}`}
				disabled={git.busy}
				onclick={() => git.askDiscard(section, row.paths)}
			/>
		</div>
	{/each}
</section>

<style>
.row {
	display: flex;
	align-items: center;
	gap: var(--spacing-1);
}

.path {
	flex: 1;
	min-width: 0;
	padding-left: calc(var(--depth) * var(--spacing-3));
	overflow: hidden;
	text-overflow: ellipsis;
	font-family: var(--font-mono);
	text-align: left;
}

.folder {
	color: var(--color-text-soft);
}

.status {
	color: var(--color-text-muted);
	font-family: var(--font-mono);
}
</style>
