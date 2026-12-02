<script lang="ts">
import GitBranch from "@lucide/svelte/icons/git-branch";
import Plus from "@lucide/svelte/icons/plus";
import Button from "./Button.svelte";
import Icon from "./Icon.svelte";

// What a click on an issue of a list does: opens the worktree started from
// it, or starts one. It sits in a container whose width the panel sets
// (`container-type: inline-size`).
let {
	worktree,
	onact,
}: { worktree: { branch: string } | undefined; onact: () => void } = $props();
</script>

<span class="action" data-action>
	<Button
		variant={worktree ? "ghost" : "default"}
		title={worktree ? "Open the worktree" : "Start a worktree from the issue"}
		onclick={onact}
	>
		<Icon icon={worktree ? GitBranch : Plus} class="size-3.5" />
		<span class="words">{worktree ? worktree.branch : "New worktree"}</span>
	</Button>
</span>

<style>
.action {
	display: flex;
	justify-content: flex-end;
	min-width: 0;
	max-width: 12rem;
}
.action :global(button) {
	max-width: 100%;
}
.words {
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}
/* In a narrow panel the button is its icon. */
@container (max-width: 540px) {
	.words {
		display: none;
	}
}
</style>
