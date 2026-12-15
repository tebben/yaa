<script lang="ts">
import ExternalLink from "@lucide/svelte/icons/external-link";
import { Icon } from "@yaa/ui";

// How to install a CLI: its page, opened in the browser, as a default
// button.
let { url }: { url: string } = $props();
</script>

<a
	class="inline-flex h-control items-center gap-1.5 rounded-control border border-border-strong/80 bg-raised px-2.5 text-sm text-text outline-focus hover:border-border-strong hover:bg-selection focus-visible:outline-1"
	href={url}
	target="_blank"
	rel="noreferrer"
	title={url}
>
	How to install
	<Icon icon={ExternalLink} class="size-3.5 text-text-muted" />
</a>
