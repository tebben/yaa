<script lang="ts">
import type { Snippet } from "svelte";
import type { Attachment } from "svelte/attachments";

// The left drawer inside the navigation column; the active section fills it.
// `region` makes it a place keyboard focus can move to, and `label` names it.
let {
	region,
	label,
	children,
}: {
	region: Attachment<HTMLElement>;
	label: string;
	children: Snippet;
} = $props();
</script>

<nav
	id="left-menu"
	class="yaa-focus-region flex min-h-0 min-w-0 w-menu shrink-0 flex-col bg-menu py-1"
	aria-label={label}
	{@attach region}
>
	{@render children()}
</nav>
