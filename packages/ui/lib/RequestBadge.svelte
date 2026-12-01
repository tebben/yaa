<script lang="ts">
import type { RequestBadge } from "@yaa/contracts/change-requests";
import RequestIcon from "./RequestIcon.svelte";

// A request's icon in its state's colour with a dot at its corner for its
// checks: red when one failed, blue while they run, green when they passed.
let { badge }: { badge: RequestBadge } = $props();

const dots = {
	failed: "bg-tone-red",
	running: "bg-tone-blue",
	passed: "bg-tone-green",
} as const;
const dot = $derived(badge.checks === "none" ? undefined : dots[badge.checks]);
</script>

<span class="relative inline-flex size-4 shrink-0 items-center justify-center">
	<RequestIcon state={badge.state} class="size-3.5" />
	{#if dot}
		<span
			class={[
				"absolute -top-0.5 -right-0.5 size-1.75 rounded-full border-menu border-[1.5px]",
				dot,
			]}
		></span>
	{/if}
</span>
