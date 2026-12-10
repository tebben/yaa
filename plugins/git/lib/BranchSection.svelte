<script lang="ts">
import { VirtualRows } from "@yaa/ui/scroll";
import ChangeMark from "./ChangeMark.svelte";
import FileName from "./FileName.svelte";
import type { GitPanelController } from "./git-panel.svelte.ts";
import LineCounts from "./LineCounts.svelte";
import ListRow from "./ListRow.svelte";
import SectionHeader from "./SectionHeader.svelte";

// What the branch changed since it left its target, committed or not.
let {
	git,
	top = 0,
	bottom = 0,
	stacked = true,
}: {
	git: GitPanelController;
	top?: number;
	bottom?: number;
	stacked?: boolean;
} = $props();
const branch = $derived(git.branchChanges);
const title = $derived(
	branch.base === null
		? "Branch changes"
		: `Since ${branch.base.target} at ${branch.base.commit.slice(0, 7)}`,
);
</script>

{#if git.shown("branch")}
	<section
		aria-label="Branch changes"
		style:--scroll-top={`calc(${top + 1} * var(--spacing-control))`}
		style:--scroll-bottom={`calc(${bottom} * var(--spacing-control))`}
	>
		<SectionHeader
			section="branch"
			{title}
			count={branch.files.length}
			open={branch.open}
			{top}
			{bottom}
			{stacked}
			ontoggle={branch.toggle}
		/>
		{#if branch.open && git.scroller}
			<VirtualRows
				rows={branch.files}
				key={(file) => file.path}
				scroller={git.scroller}
				keep={git.kept("branch", branch.files)}
				onhandle={git.attachVirtual("branch")}
			>
				{#snippet row(file)}
					<ListRow
						data-section="branch"
						data-path={file.path}
						title={file.originalPath === undefined
							? file.path
							: `${file.originalPath} → ${file.path}`}
						onclick={(event) => branch.show(file.path, event.detail === 0)}
						ondblclick={() => branch.show(file.path, true, true)}
					>
						<FileName path={file.path} />
						{#snippet mark()}
							{#if git.openAnnotations(file.path) > 0}
								<span class="notes" title="Open annotations">
									{git.openAnnotations(file.path)}
								</span>
							{/if}
							<LineCounts added={file.added} removed={file.removed} />
							<ChangeMark status={file.kind} />
						{/snippet}
					</ListRow>
				{/snippet}
			</VirtualRows>
		{/if}
	</section>
{/if}

<style>
section {
	display: contents;
}

.notes {
	flex: none;
	color: var(--color-accent);
	font-size: var(--text-xs);
}
</style>
