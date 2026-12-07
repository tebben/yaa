<script lang="ts">
import { Kbd } from "@yaa/ui";
import SwitchRow from "./SwitchRow.svelte";
import { NUMBERED, type SwitcherController } from "./switcher.svelte.ts";

// The open switcher over the window: one line per worktree or project, a thin
// rule between the groups, and the filter while `/` shows it.
let { switcher }: { switcher: SwitcherController } = $props();

const title = $derived(
	switcher.mode === "project" ? "Switch project" : "Switch worktree",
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
			<div class="flex items-baseline gap-2 border-b border-border px-4 py-2.5">
				<span class="font-semibold text-text">{title}</span>
				{#if switcher.from}
					<span class="truncate text-sm text-text-muted"
						>from {switcher.from}</span
					>
				{/if}
			</div>
			{#if switcher.filtering}
				<div class="flex items-center gap-2 border-b border-border px-4">
					<span class="font-mono text-accent">/</span>
					<input
						class="flex-1 bg-transparent py-2 text-text outline-none placeholder:text-text-muted"
						placeholder="Project or branch"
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
					{@const previous = switcher.rows[index - 1]}
					{#if !switcher.filtering &&
						previous &&
						previous.row.group !== matched.row.group}
						<hr class="mx-2 my-1 border-border">
					{/if}
					<SwitchRow
						{matched}
						number={index < NUMBERED ? index + 1 : undefined}
						dimNumber={switcher.filtering}
						age={switcher.ageOf(matched.row)}
						selected={index === switcher.selected}
						onhover={() => switcher.select(index)}
						onopen={() => switcher.openRow(index)}
					/>
				{:else}
					<p class="px-2.5 py-1.5 text-text-muted">
						{switcher.filtering
							? "Nothing matches"
							: "Nothing else to switch to"}
					</p>
				{/each}
			</div>
			<div
				class="flex items-center gap-3 border-t border-border px-4 py-2 text-sm text-text-muted"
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
					<span class="flex items-center gap-1"
						><Kbd keys={["1"]} />–<Kbd keys={["9"]} /> open</span
					>
					<span class="flex items-center gap-1"
						><Kbd keys={["J"]} /><Kbd keys={["K"]} /> move</span
					>
					<span class="flex items-center gap-1"
						><Kbd keys={["Enter"]} /> open</span
					>
					<span class="flex items-center gap-1"
						><Kbd keys={["/"]} /> filter</span
					>
					<span class="flex items-center gap-1"
						><Kbd keys={["Esc"]} /> close</span
					>
				{/if}
			</div>
		</div>
	</div>
{/if}
