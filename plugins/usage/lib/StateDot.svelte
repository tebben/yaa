<script lang="ts">
import type { WorktreeState } from "@yaa/contracts/worktree-state";

// The state of a worktree as a dot; its name is the title, and the dot has
// none for a worktree without a state.
let { state, label }: { state: WorktreeState | undefined; label: string } =
	$props();
</script>

<span
	class="dot"
	data-state={state}
	title={label}
	role="img"
	aria-label={label}
></span>

<style>
.dot {
	flex: none;
	width: 0.5rem;
	height: 0.5rem;
	border-radius: 9999px;
	background: var(--color-state-idle);
}
.dot[data-state="running"] {
	background: var(--color-state-running);
}
.dot[data-state="attention"],
.dot[data-state="unread"] {
	background: var(--color-state-attention);
}
.dot[data-state="error"] {
	background: var(--color-state-error);
}
.dot[data-state="done"] {
	background: var(--color-state-done);
}
.dot:not([data-state]) {
	background: var(--color-border-strong);
}
</style>
