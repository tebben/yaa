<script lang="ts">
import type { Snippet } from "svelte";

// A row of the project's page: a choice only a project makes, kept with
// its connector choices rather than in a settings file. `reveal` names it
// for links that open the page at it; `detail` replaces the description,
// such as with a status.
let {
	title,
	description,
	reveal,
	detail,
	children,
}: {
	title: string;
	description?: string | undefined;
	reveal?: string | undefined;
	detail?: Snippet | undefined;
	children: Snippet;
} = $props();
</script>

<div class="yaa-row flex items-center gap-3 px-3 py-2" data-reveal={reveal}>
	<div class="min-w-0 flex-1">
		<p class="text-text">{title}</p>
		{#if detail}
			{@render detail()}
		{:else if description}
			<p class="text-sm text-text-muted">{description}</p>
		{/if}
	</div>
	<div class="shrink-0" data-nav-primary>{@render children()}</div>
</div>
