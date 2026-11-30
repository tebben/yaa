<script lang="ts">
import Cloud from "@lucide/svelte/icons/cloud";
import Laptop from "@lucide/svelte/icons/laptop";
import Tag from "@lucide/svelte/icons/tag";
import type { LogRef } from "@yaa/contracts/git";
import { Icon } from "@yaa/ui";

// A branch or tag at a commit: a laptop for a local one, a cloud for a
// remote's. Only the icon shows where there is no room for the name.
let { at }: { at: LogRef } = $props();
const icons = { local: Laptop, remote: Cloud, tag: Tag } as const;
const kinds = { local: "Branch", remote: "Remote branch", tag: "Tag" } as const;
</script>

<span class={["ref", { head: at.head }]} title={`${kinds[at.kind]} ${at.name}`}>
	<Icon icon={icons[at.kind]} class="size-3 shrink-0" />
	<span class="name">{at.name}</span>
</span>

<style>
.ref {
	display: inline-flex;
	flex: 0 1 auto;
	align-items: center;
	gap: var(--spacing-1);
	min-width: 0;
	max-width: 12rem;
	padding: 0 var(--spacing-1_5);
	border: 1px solid var(--color-border-strong);
	border-radius: var(--radius-chip);
	font-family: var(--font-mono);
	font-size: var(--text-3xs);
}

.head {
	border-color: var(--color-accent);
	background: var(--color-accent-soft);
	color: var(--color-accent);
}

.name {
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

@container graph (max-width: 480px) {
	.name {
		display: none;
	}
}
</style>
