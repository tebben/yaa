<script lang="ts">
import type { Snippet } from "svelte";

// A short list of what something is, each under a muted uppercase label at
// the left, such as an issue's assignee and labels (`Fact` is one of them).
let { children }: { children: Snippet } = $props();
</script>

<dl class="facts">
	{@render children()}
</dl>

<style>
.facts {
	display: flex;
	flex: none;
	flex-direction: column;
	gap: var(--spacing-1);
	padding: var(--spacing-2) var(--spacing-3);
	border-bottom: 1px solid var(--color-border);
}
</style>
