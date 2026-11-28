<script lang="ts">
import { keyParts } from "@yaa/commands/key-chord";
import { Kbd } from "@yaa/ui";
import { untrack } from "svelte";
import LeaderRow from "./LeaderRow.svelte";
import type { LeaderMenuController } from "./leader-menu.svelte.ts";

let {
	menu,
	keysFor,
	place,
	covered,
}: {
	menu: LeaderMenuController;
	keysFor: (command: string) => readonly string[];
	// Where the app is, such as the open worktree.
	place: string;
	// Whether something else has taken the keyboard.
	covered: boolean;
} = $props();

// The menu lists what could run where it opened, so it goes when that place
// changes, or when something else takes the keyboard.
$effect(() => {
	place;
	untrack(() => menu.close());
});
$effect(() => {
	if (covered) menu.close();
});

const caps = (command: string) => keyParts(keysFor(command)[0] ?? "");
</script>

<svelte:window onblur={menu.close} />

{#if menu.open}
	<!-- Its pointer events keep focus where it was. -->
	<div
		class="fixed inset-0 z-50 flex flex-col items-end justify-end px-panel-gap pt-header pb-footer"
		role="presentation"
		onpointerdown={(event) => {
			event.preventDefault();
			if (event.target === event.currentTarget) menu.close();
		}}
	>
		<div
			class="my-panel-gap flex min-h-0 w-key-menu flex-col overflow-hidden rounded-overlay border border-border-strong bg-overlay shadow-overlay"
			role="dialog"
			aria-label="Leader menu"
		>
			<div class="border-b border-border px-3 py-2">
				<Kbd keys={menu.typed} />
			</div>
			<div class="min-h-0 overflow-y-auto py-1" {@attach menu.list}>
				{#each menu.rows as row (row.key)}
					<LeaderRow {row} onpress={() => menu.press(row.key)} />
				{:else}
					<p class="px-3 py-1 text-text-muted">No keys here</p>
				{/each}
			</div>
			<div
				class="flex items-center gap-4 border-t border-border px-3 py-2 text-sm text-text-muted"
			>
				<span class="flex items-center gap-1.5">
					<Kbd keys={caps("leader.close")} />close
				</span>
				<span class="flex items-center gap-1.5">
					<Kbd keys={caps("leader.back")} />back
				</span>
				{#if menu.overflows}
					<span class="flex items-center gap-1.5">
						<Kbd keys={caps("leader.scrollDown")} />
						<Kbd keys={caps("leader.scrollUp")} />scroll
					</span>
				{/if}
			</div>
		</div>
	</div>
{/if}
