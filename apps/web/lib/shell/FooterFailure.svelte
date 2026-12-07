<script lang="ts">
import CircleAlert from "@lucide/svelte/icons/circle-alert";
import X from "@lucide/svelte/icons/x";
import { Icon } from "@yaa/ui";
import type { Failure } from "../failures/index.ts";
import { holdWhileOver } from "./hold-while-over.ts";

// The newest failure still showing, how many more show behind it, and a way
// to put it away. The pointer or focus on it keeps the failures from
// expiring; clicking its text lists the session's failures.
let {
	failure,
	others,
	onhold,
	ondismiss,
	onlist,
}: {
	failure: Failure;
	others: number;
	onhold: (held: boolean) => void;
	ondismiss: (key: string) => void;
	onlist: () => void;
} = $props();
</script>

<span
	class="flex min-w-0 items-center gap-1 text-state-error"
	{@attach holdWhileOver(onhold)}
>
	<button
		type="button"
		class="flex min-w-0 cursor-pointer rounded-control outline-focus focus-visible:outline-1"
		title="{failure.message}. Click to see recent failures."
		onclick={onlist}
	>
		<Icon icon={CircleAlert} />
		<span class="truncate">{failure.message}</span>
	</button>
	{#if failure.count > 1}
		<span class="shrink-0 tabular-nums" title="Failed {failure.count} times"
			>×{failure.count}</span
		>
	{/if}
	{#if others > 0}
		<span
			class="shrink-0 text-text-muted tabular-nums"
			title="{others} more {others === 1 ? "failure shows" : "failures show"}"
			>+{others}</span
		>
	{/if}
	<!-- A plain button, so its icon is placed from the text's baseline as
	     every footer icon is; the zero-width space gives it that baseline. -->
	<button
		type="button"
		class="flex shrink-0 cursor-pointer rounded-control text-text-muted outline-focus hover:text-text focus-visible:outline-1"
		title="Dismiss"
		aria-label="Dismiss"
		onclick={() => ondismiss(failure.key)}
	>
		<Icon icon={X} />&#8203;
	</button>
</span>
