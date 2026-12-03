<script lang="ts">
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
}: { git: GitPanelController; top?: number; bottom?: number } = $props();
const branch = $derived(git.branchChanges);
const title = $derived(
	branch.base === null
		? "Branch changes"
		: `Since ${branch.base.target} at ${branch.base.commit.slice(0, 7)}`,
);
</script>

{#if branch.base !== null && branch.files.length > 0}
	<section aria-label="Branch changes">
		<SectionHeader
			{title}
			count={branch.files.length}
			open={branch.open}
			{top}
			{bottom}
			ontoggle={branch.toggle}
		/>
		{#if branch.open}
			<ul
				style:--scroll-top={`calc(${top + 1} * var(--spacing-control))`}
				style:--scroll-bottom={`calc(${bottom} * var(--spacing-control))`}
			>
				{#each branch.files as file (file.path)}
					<li>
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
					</li>
				{/each}
			</ul>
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
	font-size: var(--text-3xs);
}
</style>
