<script lang="ts">
import { Button, TextArea } from "@yaa/ui";
import type { ReviewPanelController } from "./review-panel.svelte.ts";

// Asks before every open finding goes to the agent: which, and how.
let { panel }: { panel: ReviewPanelController } = $props();
const SHOWN = 3;
const titles = $derived(panel.openTitles);
const asked = $derived(panel.fixingAll);
const counted = $derived(
	`${titles.length} ${titles.length === 1 ? "finding" : "findings"}`,
);
</script>

{#if asked}
	<form
		class="all"
		aria-label="Fix all open findings"
		onsubmit={(event) => {
			event.preventDefault();
			panel.confirmFixAll();
		}}
	>
		<p class="question">
			{`Send ${counted} to ${panel.review?.agent ?? "the agent"} to fix?`}
		</p>
		<ul>
			{#each titles.slice(0, SHOWN) as title, index (index)}
				<li>{title}</li>
			{/each}
			{#if titles.length > SHOWN}
				<li class="more">and {titles.length - SHOWN} more</li>
			{/if}
		</ul>
		<TextArea
			aria-label="How to fix them"
			placeholder="How to fix them (optional)"
			bind:value={asked.note}
		/>
		<div class="buttons">
			<Button onclick={() => (panel.fixingAll = undefined)}>Cancel</Button>
			<Button type="submit" variant="primary" disabled={panel.busy}>
				{`Fix ${counted}`}
			</Button>
		</div>
	</form>
{/if}

<style>
.all {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-2);
	padding: var(--spacing-3);
	border-top: 1px solid var(--color-border);
}

.question {
	color: var(--color-text);
	font-size: var(--text-sm);
}

ul {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-0_5);
	color: var(--color-text-soft);
	font-size: var(--text-xs);
}

li {
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.more {
	color: var(--color-text-muted);
}

.buttons {
	display: flex;
	justify-content: flex-end;
	gap: var(--spacing-1_5);
}
</style>
