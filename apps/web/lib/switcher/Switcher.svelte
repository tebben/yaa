<script lang="ts">
import { Kbd } from "@yaa/ui";
import SwitcherHeader from "./SwitcherHeader.svelte";
import SwitchRow from "./SwitchRow.svelte";
import {
	NUMBERED,
	rowKey,
	type SwitcherController,
} from "./switcher.svelte.ts";

// The open switcher over the window: Worktrees or Project overviews, toggled
// with Tab, with the active item pinned on top and `/` showing the filter.
let { switcher }: { switcher: SwitcherController } = $props();

const title = $derived(
	switcher.mode === "project" ? "Open project overview" : "Switch worktree",
);
const placeholder = $derived(
	switcher.mode === "project"
		? "Project"
		: switcher.singleProject
			? "Branch"
			: "Project or branch",
);
</script>

{#if switcher.open}
	<div
		class="fixed inset-0 z-50 flex justify-center bg-chrome/60 pt-palette-offset"
		role="presentation"
		onpointerdown={(event) => {
			if (event.target !== event.currentTarget) return;
			event.preventDefault();
			switcher.hide();
		}}
	>
		<div
			class="flex h-fit max-h-2/3 w-switcher max-w-[calc(100vw_-_2_*_var(--spacing-modal-inset))] flex-col overflow-hidden rounded-overlay border border-border-strong bg-overlay shadow-overlay outline-none"
			role="dialog"
			aria-modal="true"
			aria-label={title}
			tabindex="-1"
			{@attach switcher.frame}
		>
			<SwitcherHeader
				mode={switcher.mode}
				from={switcher.from}
				waiting={switcher.waiting}
				onmode={switcher.setMode}
			/>
			{#if switcher.filtering}
				<div
					class="flex items-center gap-2 border-b border-border bg-raised px-3.5"
				>
					<span class="font-mono text-accent">/</span>
					<input
						class="flex-1 bg-transparent py-2 text-text outline-none placeholder:text-text-muted"
						{placeholder}
						spellcheck="false"
						aria-label="Filter"
						bind:value={() => switcher.query, (text) => (switcher.query = text)}
						{@attach switcher.field}
					>
					<Kbd keys={["Esc"]} />
					<span class="text-sm text-text-muted">clear</span>
				</div>
			{/if}
			<div
				class="flex flex-col overflow-y-auto p-1.5"
				role="listbox"
				aria-label={title}
			>
				{#each switcher.rows as matched, index (matched.row.id)}
					<SwitchRow
						{matched}
						keyCap={rowKey(index)}
						dimNumber={switcher.filtering}
						hideProject={switcher.mode === "worktree" && switcher.singleProject}
						age={switcher.ageOf(matched.row)}
						pinTag={switcher.pinTag(matched.row)}
						dismissible={switcher.canDismiss(matched.row)}
						selected={index === switcher.selected}
						onhover={() => switcher.select(index)}
						onopen={() => switcher.openRow(index)}
						ondismiss={() => switcher.dismissRow(index)}
					/>
					{#if index === 0 && switcher.showDividerAfterFirst}
						<hr class="mx-2.5 my-1 shrink-0 border-0 border-t border-border">
					{/if}
				{:else}
					<p class="px-2.5 py-1.5 text-text-muted">
						{switcher.filtering
							? "Nothing matches"
							: "Nothing else to switch to"}
					</p>
				{/each}
			</div>
			<div
				class="flex flex-wrap items-center gap-3 border-t border-border px-3.5 py-2 text-xs text-text-muted"
			>
				{#if switcher.filtering}
					<span class="flex items-center gap-1"
						><Kbd keys={["↑"]} /><Kbd keys={["↓"]} /> move</span
					>
					<span class="flex items-center gap-1"
						><Kbd keys={["Enter"]} /> open</span
					>
					<span class="flex items-center gap-1"
						><Kbd keys={["Esc"]} /> clear filter</span
					>
				{:else}
					<span class="flex items-center gap-1">
						<Kbd keys={["1"]} />–<Kbd keys={["9"]} />{#if switcher.rows
							.length >= NUMBERED}
							<Kbd keys={["0"]} />
						{/if}
						open
					</span>
					<span class="flex items-center gap-1"
						><Kbd keys={["j"]} /><Kbd keys={["k"]} /> move</span
					>
					<span class="flex items-center gap-1"
						><Kbd keys={["Enter"]} /> open</span
					>
					<span class="flex items-center gap-1"
						><Kbd keys={["/"]} /> filter</span
					>
					{#if switcher.canDismissSelected}
						<span class="flex items-center gap-1"
							><Kbd keys={["d"]} /> dismiss</span
						>
					{/if}
					<span class="flex items-center gap-1"
						><Kbd keys={["Esc"]} /> close</span
					>
				{/if}
			</div>
		</div>
	</div>
{/if}
