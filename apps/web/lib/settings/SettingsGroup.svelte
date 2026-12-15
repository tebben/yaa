<script lang="ts">
import type { Snippet } from "svelte";

// A titled group of a settings page: a muted uppercase heading, with its
// controls at the right where it has some, over its rows, parted by
// hairlines (docs/design/ui.md, Settings screen).
let {
	title,
	end,
	children,
}: { title: string; end?: Snippet; children: Snippet } = $props();
</script>

<section>
	<h2
		class="flex items-center px-3 pt-3.5 pb-1.5 text-2xs font-semibold tracking-wider text-text-muted uppercase"
	>
		{title}
		{#if end}
			<span class="ml-auto flex normal-case">{@render end()}</span>
		{/if}
	</h2>
	<div class="flex flex-col divide-y divide-border">
		{@render children()}
	</div>
</section>
