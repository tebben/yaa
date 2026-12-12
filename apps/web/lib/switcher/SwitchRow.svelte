<script lang="ts">
import Check from "@lucide/svelte/icons/check";
import X from "@lucide/svelte/icons/x";
import { isWaiting } from "@yaa/contracts/worktree-state";
import { Highlight, Kbd } from "@yaa/ui";
import { positionSpans } from "@yaa/ui/highlight";
import type { Attachment } from "svelte/attachments";
import StateGlyph from "../StateGlyph.svelte";
import { stateBadges, stateHint } from "../worktree-state.ts";
import type { MatchedRow } from "./switch-rows.ts";
import type { PinTag } from "./switcher.svelte.ts";

// One line of the switcher, in fixed columns: number as a key cap, state,
// project (omitted when only one project exists), branch or counts, reason,
// and either a here/active pill or the state-coloured tabular age.
let {
	matched,
	keyCap,
	dimNumber,
	hideProject,
	age,
	pinTag,
	dismissible,
	selected,
	onhover,
	onopen,
	ondismiss,
}: {
	matched: MatchedRow;
	keyCap: string | undefined;
	dimNumber: boolean;
	hideProject: boolean;
	age: string | undefined;
	pinTag: PinTag | undefined;
	dismissible: boolean;
	selected: boolean;
	onhover(): void;
	onopen(): void;
	ondismiss(): void;
} = $props();

const row = $derived(matched.row);
const ageTone = $derived(
	isWaiting(row.state) || row.state === "running"
		? stateBadges[row.state].text
		: "text-text-muted",
);
const dismissLabel = $derived(
	row.state === "error" ? "Dismiss error (d)" : "Mark as read (d)",
);
const intoView: Attachment<HTMLElement> = (node) =>
	node.scrollIntoView({ block: "nearest" });
</script>

<div
	role="option"
	tabindex="-1"
	aria-selected={selected}
	class="group flex h-control w-full shrink-0 items-center rounded-control hover:bg-hover aria-selected:bg-selection aria-selected:ring-1 aria-selected:ring-inset aria-selected:ring-focus"
	onpointermove={() => {
		if (!selected) onhover();
	}}
	{@attach selected ? intoView : undefined}
>
	<button
		type="button"
		tabindex="-1"
		class="flex h-full min-w-0 flex-1 cursor-pointer items-center gap-3 px-2.5 text-left"
		onclick={onopen}
	>
		<span
			class={["flex w-kbd shrink-0 justify-center", dimNumber && "opacity-50"]}
		>
			{#if keyCap !== undefined}
				<Kbd keys={[keyCap]} />
			{/if}
		</span>
		<span title={stateHint(row.state)} class="flex shrink-0">
			<StateGlyph
				state={row.state}
				class={["size-4", stateBadges[row.state].text]}
			/>
			<span class="sr-only">{stateBadges[row.state].label}:</span>
		</span>
		{#if !hideProject}
			<span
				class={[
					"w-switcher-project shrink-0 truncate",
					row.worktree ? "text-text-soft" : "font-medium text-text",
				]}
			>
				<Highlight
					text={row.project.name}
					spans={positionSpans(matched.project)}
				/>
			</span>
		{/if}
		{#if row.worktree}
			<span
				class={[
					"shrink-0 truncate font-mono text-sm text-text",
					hideProject ? "w-field" : "w-switcher-branch",
				]}
			>
				<Highlight
					text={row.worktree.branch}
					spans={positionSpans(matched.branch)}
				/>
			</span>
		{:else}
			<span class="w-switcher-branch shrink-0 truncate text-sm text-text-muted"
				>{row.summary}</span
			>
		{/if}
		<span
			class="min-w-0 flex-1 truncate text-sm text-text-muted group-aria-selected:text-text-soft"
			title={row.reason}
			>{row.reason ?? ""}</span
		>
		{#if pinTag !== undefined}
			<span
				class={[
					"shrink-0 rounded-chip border px-1.5 py-0.5 text-2xs leading-none font-medium",
					pinTag === "here"
						? "border-border-strong bg-raised text-text-soft"
						: "border-accent/30 bg-accent-soft text-accent",
				]}
				>{pinTag}</span
			>
		{:else if age !== undefined}
			<span class={["shrink-0 text-xs tabular-nums", ageTone]}>{age}</span>
		{/if}
	</button>
	{#if dismissible}
		<button
			type="button"
			tabindex="-1"
			title={dismissLabel}
			aria-label={dismissLabel}
			class={[
				"mr-1.5 flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-chip text-text-muted hover:bg-raised hover:text-text",
				!selected && "opacity-0 group-hover:opacity-100",
			]}
			onclick={(event) => {
				event.stopPropagation();
				ondismiss();
			}}
		>
			{#if row.state === "error"}
				<X class="size-3.5" />
			{:else}
				<Check class="size-3.5" />
			{/if}
		</button>
	{/if}
</div>
