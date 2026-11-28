<script lang="ts">
import type { Snippet } from "svelte";

// A box with a title over its content, such as a column of an overlay.
// `actions` sit at the end of the title row. Fills the space it is given.
let {
	title,
	actions,
	children,
}: {
	title: string;
	actions?: Snippet;
	children: Snippet;
} = $props();
</script>

<section
	class="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-overlay border border-border-strong bg-overlay shadow-overlay"
>
	<header
		class="flex h-panel-header shrink-0 items-center gap-2 border-b border-border pr-1.5 pl-3"
	>
		<h2 class="min-w-0 flex-1 truncate font-medium text-sm text-text-soft">
			{title}
		</h2>
		{@render actions?.()}
	</header>
	{@render children()}
</section>
