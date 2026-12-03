<script lang="ts">
import Hash from "@lucide/svelte/icons/hash";
import Search from "@lucide/svelte/icons/search";
import type { IssueSummary } from "@yaa/contracts/issue-tracker";
import type { ReviewReference } from "@yaa/contracts/review";
import { Button, TextField } from "@yaa/ui";
import type { ReviewPanelController } from "./review-panel.svelte.ts";

// Picks an issue from the project's configured tracker, or lets the user type
// a key directly when filtering finds nothing or no tracker is connected.
let {
	panel,
	addedKeys,
	onadd,
	oncancel,
}: {
	panel: ReviewPanelController;
	addedKeys: ReadonlySet<string>;
	onadd: (reference: ReviewReference) => void;
	oncancel: () => void;
} = $props();

let query = $state("");
const filtered = $derived.by(() => {
	const needle = query.trim().toLowerCase();
	return panel.trackerIssues.filter((issue) => {
		if (addedKeys.has(issue.key)) return false;
		if (needle === "") return true;
		return (
			issue.key.toLowerCase().includes(needle) ||
			issue.title.toLowerCase().includes(needle)
		);
	});
});

const pick = (issue: IssueSummary) => {
	onadd({
		kind: "issue",
		key: issue.key,
		title: issue.title,
		url: issue.url,
	});
};

const addManual = () => {
	const text = query.trim().replace(/^#/, "");
	if (text === "") return;
	const exact = panel.trackerIssues.find(
		(issue) => issue.key.toLowerCase() === text.toLowerCase(),
	);
	if (exact !== undefined) {
		pick(exact);
		return;
	}
	onadd({ kind: "issue", key: text, title: "", url: "" });
};
</script>

<div class="picker">
	<TextField
		icon={panel.hasIssueTracker ? Search : Hash}
		aria-label="Issue key"
		placeholder={panel.hasIssueTracker
			? "Filter issues or type key (e.g. PROJ-12)"
			: "PROJ-12 or 42"}
		bind:value={query}
	/>
	{#if panel.hasIssueTracker}
		<div class="issues" role="listbox" aria-label="Project issues">
			{#if panel.loadingIssues && panel.trackerIssues.length === 0}
				<p class="empty">Loading issues…</p>
			{:else if filtered.length === 0}
				<p class="empty">
					{query.trim() === ""
						? "No open issues in the tracker."
						: "No matching issues — press Add to use this key."}
				</p>
			{:else}
				{#each filtered.slice(0, 20) as issue (issue.key)}
					<button type="button" class="issue" onclick={() => pick(issue)}>
						<span class="key">{issue.key}</span>
						<span class="title">{issue.title}</span>
					</button>
				{/each}
			{/if}
		</div>
	{/if}
	<div class="buttons">
		<Button onclick={oncancel}>Cancel</Button>
		<Button disabled={query.trim() === ""} onclick={addManual}>Add</Button>
	</div>
</div>

<style>
.picker {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-2);
}

.issues {
	display: flex;
	flex-direction: column;
	max-height: 11rem;
	overflow: auto;
	border: 1px solid var(--color-border);
	border-radius: var(--radius-control);
	background: var(--color-surface);
	padding: var(--spacing-1);
}

.issue {
	display: flex;
	align-items: center;
	gap: var(--spacing-2);
	width: 100%;
	padding: var(--spacing-1_5) var(--spacing-2);
	border-radius: var(--radius-chip);
	text-align: left;
	font-size: var(--text-xs);
	color: var(--color-text-soft);
}

.issue:hover,
.issue:focus-visible {
	background: var(--color-hover);
	color: var(--color-text);
	outline: none;
}

.key {
	flex: none;
	font-family: var(--font-mono);
	color: var(--color-text-muted);
}

.title {
	flex: 1;
	min-width: 0;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.empty {
	padding: var(--spacing-2);
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}

.buttons {
	display: flex;
	justify-content: flex-end;
	gap: var(--spacing-1_5);
}
</style>
