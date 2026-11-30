<script lang="ts">
import type {
	EditorTarget,
	GitChangeKind,
} from "@yaa/contracts/worktree-files";
import ChangeMark from "./ChangeMark.svelte";
import FileName from "./FileName.svelte";
import type { GraphPanelController } from "./graph-panel.svelte.ts";
import LineCounts from "./LineCounts.svelte";
import ListRow from "./ListRow.svelte";

// The files an unfolded row lists, each opening its diff.
let {
	graph,
	files,
}: {
	graph: GraphPanelController;
	files: readonly {
		key: string;
		path: string;
		status: GitChangeKind;
		target: EditorTarget;
		added?: number | null;
		removed?: number | null;
	}[];
} = $props();
</script>

<ul>
	{#each files as file (file.key)}
		<li>
			<ListRow
				title={file.path}
				data-row
				onclick={(event) =>
					graph.openDocument({
						target: file.target,
						focus: event.detail === 0,
					})}
				ondblclick={() =>
					graph.openDocument({ target: file.target, keep: true })}
			>
				<FileName path={file.path} />
				{#snippet mark()}
					<LineCounts added={file.added} removed={file.removed} />
					<ChangeMark status={file.status} />
				{/snippet}
			</ListRow>
		</li>
	{/each}
</ul>
