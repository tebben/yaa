<script lang="ts">
import { Check } from "@lucide/svelte";
import type { SourceFilter, SourcePreview } from "@yaa/contracts/kb";
import { Button, Kbd, Segmented, Switch } from "@yaa/ui";
import { untrack } from "svelte";
import {
	count,
	itemNoun,
	SINCE_DAYS,
	shortDate,
	sinceDaysOf,
	sinceDaysValue,
	toggled,
} from "../format.ts";
import type { Knowledge, SourceOption } from "./knowledge.svelte.ts";
import Sheet from "./Sheet.svelte";
import { itemIcon, sourceIcon } from "./source-icon.ts";

// Follows a project's issues or change requests, or a plugin's source, in a
// space, or changes what a followed one reads: which states, how far back,
// whether with comments, and, before following, how many items that adds
// now (docs/spec/16-knowledge-base.md, Sources).
let {
	knowledge,
	space,
	option,
	filter: initial,
	onsave,
	onclose,
}: {
	knowledge: Knowledge;
	space: string;
	option: SourceOption;
	filter: SourceFilter;
	// Saves the filter; following anew or changing a followed source.
	onsave: (filter: SourceFilter) => void;
	onclose: () => void;
} = $props();

const PREVIEW_DELAY_MS = 250;
let filter = $state<SourceFilter>(untrack(() => ({ ...initial })));
let preview = $state<SourcePreview | undefined>(undefined);
let failed = $state<string | undefined>(undefined);
const kind = $derived(option.kind);
const filtered = $derived(kind === "issues" || kind === "requests");
const noun = $derived(itemNoun(option.name, kind));
const states = $derived(
	kind === "requests"
		? (["open", "merged", "closed"] as const)
		: (["open", "closed"] as const),
);
const Icon = $derived(sourceIcon({ kind: option.kind, mode: "watch" }));

// Reads the preview again a moment after the filter changes.
$effect(() => {
	const asked = $state.snapshot(filter);
	const timer = setTimeout(() => {
		knowledge.previewSource(option, asked).then(
			(found) => {
				preview = found;
				failed = undefined;
			},
			(error: unknown) => {
				failed = error instanceof Error ? error.message : String(error);
			},
		);
	}, PREVIEW_DELAY_MS);
	return () => clearTimeout(timer);
});

const save = () => {
	onclose();
	onsave($state.snapshot(filter));
};
const spaceName = $derived(knowledge.spaceName(space));
</script>

<Sheet
	icon={Icon}
	title={`Follow ${noun} in ${spaceName}`}
	description={`${option.name}. Each one becomes one document, kept up to date every 15 minutes.`}
	{onclose}
	onsubmit={save}
>
	{#if filtered}
		<div class="line">
			<span class="label">Which</span>
			<div class="states">
				{#each states as state (state)}
					{@const on = filter.states.includes(state)}
					<button
						type="button"
						class="state"
						class:on
						aria-pressed={on}
						onclick={() => {
							filter.states = toggled(filter.states, state);
						}}
					>
						{#if on}
							<Check size={12} />
						{/if}
						{state.charAt(0).toUpperCase()}{state.slice(1)}
					</button>
				{/each}
			</div>
		</div>
		<div class="line">
			<span class="label">Changed since</span>
			<Segmented
				value={sinceDaysValue(filter.sinceDays)}
				options={SINCE_DAYS}
				label="Changed since"
				onchange={(value) => {
					filter.sinceDays = sinceDaysOf(value);
				}}
			/>
		</div>
		<div class="line">
			<span class="label">Include</span>
			<label class="toggle">
				<Switch
					checked={filter.comments}
					label={kind === "requests" ? "Review comments" : "Comments"}
					onchange={(on) => {
						filter.comments = on;
					}}
				/>
				{kind === "requests" ? "Review comments" : "Comments"}
			</label>
			{#if kind === "issues"}
				<label class="toggle">
					<Switch
						checked={filter.labelsAsTags}
						label="Labels as tags"
						onchange={(on) => {
							filter.labelsAsTags = on;
						}}
					/>
					Labels as tags
				</label>
			{/if}
		</div>
	{/if}
	<div class="line top">
		<span class="label">This adds</span>
		<div class="adds">
			{#if failed !== undefined}
				<p class="failed">Could not look ahead: {failed}</p>
			{:else if preview === undefined}
				<p class="muted">Looking…</p>
			{:else if preview === null}
				<p class="muted">
					Everything it gives, one document each. It cannot tell how many ahead.
				</p>
			{:else}
				<p class="headline">
					<strong
						>{count(preview.count, noun.replace(/s$/, ""), noun)} now</strong
					>
					<span class="muted"> · of {preview.total.toLocaleString("en")}</span>
				</p>
				{#if preview.sample.length > 0}
					<ul class="sample">
						{#each preview.sample as item (item.title)}
							{@const mark = itemIcon(kind, item.state)}
							<li>
								<mark.icon size={14} color={mark.tone} />
								<span class="title">{item.title}</span>
								<span class="muted"
									>{[item.state, shortDate(item.changedAt, Date.now())]
										.filter((part) => part !== null && part !== "")
										.join(" · ")}</span
								>
							</li>
						{/each}
						{#if preview.count > preview.sample.length}
							<li class="muted more">
								and
								{(preview.count - preview.sample.length).toLocaleString("en")}
								more
							</li>
						{/if}
					</ul>
				{/if}
			{/if}
		</div>
	</div>
	{#snippet note()}
		Stop following later from Sources; you choose then whether its documents
		stay.
	{/snippet}
	{#snippet actions()}
		<Button variant="ghost" onclick={onclose}>Cancel</Button>
		<Button variant="primary" onclick={save}
			>{preview?.count === undefined
				? "Follow"
				: `Follow ${count(preview.count, noun.replace(/s$/, ""), noun)}`}</Button
		>
		<Kbd keys={["Ctrl", "Enter"]} />
	{/snippet}
</Sheet>

<style>
.line {
	display: flex;
	align-items: center;
	gap: var(--spacing-3);
	padding-bottom: var(--spacing-3);
	border-bottom: 1px solid var(--color-border);
	font-size: var(--text-sm);
}
.line:last-child {
	padding-bottom: 0;
	border-bottom: none;
}
.line.top {
	align-items: flex-start;
}
.label {
	flex: none;
	width: var(--spacing-sheet-label);
	color: var(--color-text-soft);
}
.states {
	display: flex;
	gap: var(--spacing-1_5);
}
.state {
	display: inline-flex;
	align-items: center;
	gap: var(--spacing-1);
	height: var(--spacing-control);
	padding: 0 var(--spacing-2_5);
	border: 1px solid var(--color-border-strong);
	border-radius: var(--radius-control);
	color: var(--color-text-soft);
}
.state.on {
	border-color: var(--color-accent);
	background: var(--color-selection);
	color: var(--color-text);
}
.toggle {
	display: inline-flex;
	align-items: center;
	gap: var(--spacing-2);
}
.adds {
	display: flex;
	flex: 1;
	flex-direction: column;
	gap: var(--spacing-2);
	min-width: 0;
}
.adds p {
	margin: 0;
}
.headline strong {
	font-size: var(--text-base);
	font-weight: var(--font-weight-semibold);
}
.muted {
	color: var(--color-text-muted);
}
.failed {
	color: var(--color-state-error);
}
.sample {
	margin: 0;
	padding: 0;
	overflow: hidden;
	border: 1px solid var(--color-border);
	border-radius: var(--radius-control);
	background: var(--color-menu);
	list-style: none;
}
.sample li {
	display: flex;
	align-items: center;
	gap: var(--spacing-2);
	padding: var(--spacing-2) var(--spacing-3);
}
.sample li + li {
	border-top: 1px solid var(--color-border);
}
.title {
	flex: 1;
	min-width: 0;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}
.more {
	padding-left: calc(var(--spacing-3) + var(--spacing-3_5) + var(--spacing-2));
}
</style>
