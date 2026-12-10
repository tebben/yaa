<script lang="ts">
import Globe from "@lucide/svelte/icons/globe";
import Lock from "@lucide/svelte/icons/lock";
import type { IssueVisibility } from "@yaa/contracts/issue-tracker";
import Icon from "./Icon.svelte";

// Who can see an issue once created: a public tracker's stands out, since
// anyone can read what is written there.
let { visibility }: { visibility: IssueVisibility } = $props();
</script>

{#if visibility === "public"}
	<span class="chip public"><Icon icon={Globe} class="size-3.5" />Public</span>
{:else}
	<span class="chip"
		><Icon icon={Lock} class="size-3.5" />{visibility === "internal"
			? "Internal"
			: "Private"}</span
	>
{/if}

<style>
.chip {
	display: inline-flex;
	flex: none;
	align-items: center;
	gap: var(--spacing-1_5);
	height: var(--spacing-control);
	padding: 0 var(--spacing-1_5);
	border-radius: var(--radius-control);
	color: var(--color-text-muted);
	font-size: var(--text-sm);
}

.public {
	padding: 0 var(--spacing-2);
	border: 1px solid
		color-mix(in srgb, var(--color-state-attention) 40%, transparent);
	background: color-mix(in srgb, var(--color-state-attention) 10%, transparent);
	color: var(--color-state-attention);
}
</style>
