<script lang="ts">
import type { Snippet } from "svelte";

// A line in place of, or above, a finder's list: why it is empty or short, or
// with `problem` what went wrong.
let { problem = false, children }: { problem?: boolean; children: Snippet } =
	$props();
</script>

<p class={["note", { problem }]} role={problem ? "alert" : undefined}>
	{@render children()}
</p>

<style>
.note {
	padding: var(--spacing-2) var(--spacing-3);
	color: var(--color-text-muted);
}

.problem {
	overflow: auto;
	font-family: var(--font-mono);
	font-size: var(--text-sm);
	white-space: pre-wrap;
	color: var(--color-state-error);
}
</style>
