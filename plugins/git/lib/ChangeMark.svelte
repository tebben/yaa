<script lang="ts">
import type { GitChangeKind } from "@yaa/contracts/worktree-files";

// The letter a change is marked with, in the colour of what it stands for. A
// folder has none, but keeps the room, so the buttons beside it line up.
let { status }: { status: GitChangeKind | undefined } = $props();

const marks = {
	modified: { letter: "M", name: "Modified" },
	added: { letter: "A", name: "Added" },
	deleted: { letter: "D", name: "Deleted" },
	renamed: { letter: "R", name: "Renamed" },
	copied: { letter: "C", name: "Copied" },
	typeChanged: { letter: "T", name: "Type changed" },
	untracked: { letter: "U", name: "Untracked" },
	unmerged: { letter: "!", name: "Conflict" },
} as const;
const mark = $derived(status && marks[status]);
</script>

<span class={status} title={mark?.name}>{mark?.letter}</span>

<style>
span {
	flex: none;
	width: var(--spacing-3_5);
	font-family: var(--font-mono);
	font-size: var(--text-xs);
	font-weight: var(--font-weight-medium);
	text-align: center;
}

.modified,
.typeChanged {
	color: var(--color-state-attention);
}

.added,
.copied,
.untracked {
	color: var(--color-state-done);
}

.renamed {
	color: var(--color-state-running);
}

.deleted,
.unmerged {
	color: var(--color-state-error);
}
</style>
