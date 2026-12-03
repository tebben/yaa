<script lang="ts">
import LoaderCircle from "@lucide/svelte/icons/loader-circle";
import Sparkles from "@lucide/svelte/icons/sparkles";
import { Button, Icon, Segmented, TextArea } from "@yaa/ui";
import type { ReviewPanelController } from "./review-panel.svelte.ts";

// Publishing in place at the foot: the verdict the host allows, the summary,
// and what will be posted where.
let { panel }: { panel: ReviewPanelController } = $props();
const form = $derived(panel.publishing);
const own = $derived(panel.review?.own ?? true);
const WHY = {
	change: "on the whole change",
	file: "on a whole file",
	notInDiff: "not in the request's diff",
	changed: "changed since the request's head",
	base: "on an older text",
} as const;
</script>

{#if form}
	<form
		class="publish"
		aria-label="Publish"
		onsubmit={(event) => {
			event.preventDefault();
			panel.post();
		}}
	>
		<p class="note">
			Tick what to post with {panel.keysFor("review.pick")[0] ?? "a click"}.
		</p>
		{#if !own}
			<Segmented
				label="Verdict"
				value={form.verdict}
				options={[
					{ value: "comment", label: "Comment" },
					{ value: "approve", label: "Approve" },
					{ value: "requestChanges", label: "Request changes" },
				]}
				onchange={(verdict) => {
					if (
						verdict === "comment" ||
						verdict === "approve" ||
						verdict === "requestChanges"
					) {
						form.verdict = verdict;
					}
				}}
			/>
		{/if}
		<TextArea
			aria-label="Summary"
			placeholder="Summary"
			readonly={form.generating}
			bind:value={form.body}
		/>
		<div class="generate">
			<Button
				variant="ghost"
				disabled={form.generating}
				onclick={panel.generateSummary}
				title="Write the summary from the review and the ticked findings"
			>
				<Icon
					icon={form.generating ? LoaderCircle : Sparkles}
					class="size-3.5"
				/>
				{form.generating ? "Generating" : "Generate"}
			</Button>
		</div>
		{#if form.plan}
			<p class="note">
				{form.plan.inline.length} inline, {form.plan.summary.length} in the
				summary
			</p>
			{#each form.plan.summary as { id, why } (id)}
				<p class="note why">
					{panel.publishable.find((one) => one.id === id)?.title ?? "A note"}:
					{WHY[why]}
				</p>
			{/each}
			{#if form.plan.needsPush}
				<p class="note problem">
					The branch differs from the request's head: push first, or changed
					lines go in the summary.
				</p>
			{/if}
		{/if}
		<div class="buttons">
			<Button onclick={panel.closePublishing}>Cancel</Button>
			<Button
				type="submit"
				variant="primary"
				disabled={form.posting ||
					(form.picked.size === 0 && form.body.trim() === "")}
			>
				{own ? "Publish comments" : "Publish review"}
			</Button>
		</div>
	</form>
{/if}

<style>
/* At most half the panel, so the list stays to tick in. */
.publish {
	display: flex;
	flex: none;
	flex-direction: column;
	gap: var(--spacing-2);
	max-height: 50%;
	overflow-y: auto;
	padding: var(--spacing-3);
	border-top: 1px solid var(--color-border);
}

.note {
	color: var(--color-text-muted);
	font-size: var(--text-sm);
}

.why {
	font-size: var(--text-xs);
}

.problem {
	color: var(--color-state-attention);
}

.buttons {
	position: sticky;
	bottom: calc(-1 * var(--spacing-3));
	display: flex;
	justify-content: flex-end;
	gap: var(--spacing-1_5);
	padding-block: var(--spacing-2) var(--spacing-3);
	margin-bottom: calc(-1 * var(--spacing-3));
	background: var(--color-surface);
}
</style>
