<script lang="ts">
import ArrowRight from "@lucide/svelte/icons/arrow-right";
import { Icon } from "@yaa/ui";
import type { LeaderRow } from "./leader-menu.svelte.ts";

let { row, onpress }: { row: LeaderRow; onpress: () => void } = $props();

const tones = {
	blue: "text-tone-blue",
	green: "text-tone-green",
	orange: "text-tone-orange",
	red: "text-tone-red",
	purple: "text-tone-purple",
	cyan: "text-tone-cyan",
	neutral: "text-tone-neutral",
};
</script>

<button
	type="button"
	tabindex="-1"
	class="flex h-row w-full items-center gap-2 px-3 text-left hover:bg-hover"
	onclick={onpress}
>
	<span class="w-4 shrink-0 text-center font-mono text-accent"
		>{row.label}</span
	>
	<ArrowRight class="size-3.5 shrink-0 text-text-muted" aria-hidden="true" />
	<Icon icon={row.icon} class={["size-3.5", tones[row.tone]].join(" ")} />
	<span class={["truncate", row.group && "text-text-soft"]}
		>{row.group ? `+${row.name}` : row.name}</span
	>
</button>
