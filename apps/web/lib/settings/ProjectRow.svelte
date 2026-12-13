<script lang="ts">
import type { Snippet } from "svelte";

// A row of the project's page: a choice only a project makes, kept with
// its connector choices rather than in a settings file.
let {
	title,
	description,
	children,
}: { title: string; description: string; children: Snippet } = $props();
</script>

<div class="yaa-row flex items-center gap-3 px-3 py-2">
	<div class="min-w-0 flex-1">
		<p class="text-text">{title}</p>
		<p class="text-sm text-text-muted">{description}</p>
	</div>
	<div class="shrink-0" data-nav-primary>{@render children()}</div>
</div>
