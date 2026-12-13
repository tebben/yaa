<script lang="ts">
import type { Snippet } from "svelte";

// A titled group of a settings page: a muted uppercase heading over its
// rows, parted by hairlines (docs/design/ui.md, Settings screen).
let { title, children }: { title: string; children: Snippet } = $props();
</script>

<section>
	<h2
		class="px-3 pt-3.5 pb-1.5 text-2xs font-semibold tracking-wider text-text-muted uppercase"
	>
		{title}
	</h2>
	<div class="flex flex-col divide-y divide-border">
		{@render children()}
	</div>
</section>
