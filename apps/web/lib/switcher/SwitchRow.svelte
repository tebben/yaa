<script lang="ts">
import { Highlight, Kbd } from "@yaa/ui";
import { positionSpans } from "@yaa/ui/highlight";
import type { Attachment } from "svelte/attachments";
import StateGlyph from "../StateGlyph.svelte";
import { stateBadges, stateHint } from "../worktree-state.ts";
import type { MatchedRow } from "./switch-rows.ts";

// One line of the switcher, in fixed columns: number as a key cap, state,
// project, branch, reason and age. A project's row has its counts in the
// branch's column. The selected row gets an accent bar; where you are is
// dimmed.
let {
	matched,
	number,
	dimNumber,
	age,
	selected,
	onhover,
	onopen,
}: {
	matched: MatchedRow;
	number: number | undefined;
	dimNumber: boolean;
	age: string | undefined;
	selected: boolean;
	onhover(): void;
	onopen(): void;
} = $props();

const row = $derived(matched.row);
const here = $derived(row.group === "here");
const intoView: Attachment<HTMLElement> = (node) =>
	node.scrollIntoView({ block: "nearest" });
</script>

<button
	type="button"
	tabindex="-1"
	role="option"
	aria-selected={selected}
	class={[
		"flex h-control w-full shrink-0 items-center gap-3 rounded-control border-l-2 border-transparent px-2.5 text-left aria-selected:border-accent aria-selected:bg-selection",
		here && "opacity-60",
	]}
	onpointermove={() => {
		if (!selected) onhover();
	}}
	onclick={onopen}
	{@attach selected ? intoView : undefined}
>
	<span
		class={["flex w-kbd shrink-0 justify-center", dimNumber && "opacity-50"]}
	>
		{#if number !== undefined}
			<Kbd keys={[String(number)]} />
		{/if}
	</span>
	<span title={stateHint(row.state)} class="flex shrink-0">
		<StateGlyph
			state={row.state}
			class={["size-4", stateBadges[row.state].text]}
		/>
		<span class="sr-only">{stateBadges[row.state].label}:</span>
	</span>
	<span
		class={[
			"w-switcher-project shrink-0 truncate",
			row.worktree || here ? "text-text-soft" : "text-text",
		]}
	>
		<Highlight text={row.project.name} spans={positionSpans(matched.project)} />
	</span>
	{#if row.worktree}
		<span class="w-switcher-branch shrink-0 truncate font-mono text-text">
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
		class="min-w-0 flex-1 truncate text-sm text-text-muted"
		title={row.reason}
		>{row.reason ?? ""}</span
	>
	<span class="shrink-0 text-sm text-text-muted">{age ?? ""}</span>
</button>
