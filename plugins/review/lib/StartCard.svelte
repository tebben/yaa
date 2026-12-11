<script lang="ts">
import FileText from "@lucide/svelte/icons/file-text";
import { referenceTitle } from "@yaa/contracts/review-report";
import {
	Button,
	Segmented,
	Select,
	Switch,
	TextArea,
	TextField,
} from "@yaa/ui";
import IssuePicker from "./IssuePicker.svelte";
import type { ReviewPanelController } from "./review-panel.svelte.ts";
import ToolsLine from "./ToolsLine.svelte";

// What a review starts from: the reference it found, with a switch each and
// a way to add one; the base; the agent; the instructions; what to look at
// most (docs/spec/14-review.md, Starting a review).
let { panel }: { panel: ReviewPanelController } = $props();
const form = $derived(panel.start);
let adding = $state<"issue" | "file" | "text">();
let value = $state("");

const addedIssueKeys = $derived(
	new Set(
		(form?.references ?? []).flatMap((ref) =>
			ref.kind === "issue" ? [ref.key] : [],
		),
	),
);

const add = () => {
	const text = value.trim();
	if (text === "" || adding === undefined || adding === "issue") return;
	panel.addReference(
		adding === "file" ? { kind: "file", path: text } : { kind: "text", text },
	);
	adding = undefined;
	value = "";
};
</script>

{#if form}
	<form
		class="start"
		aria-label="Start review"
		onsubmit={(event) => {
			event.preventDefault();
			panel.beginReview();
		}}
	>
		<header>
			<h2>{form.secondOpinion ? "Second opinion" : "Review this branch"}</h2>
			<p class="note">
				{#if form.secondOpinion}
					Another agent reviews the same branch on its own. What both find is
					marked as agreed.
				{:else}
					An agent reads the branch against what it was meant to do and writes
					findings here. It changes no files.
				{/if}
			</p>
		</header>
		<h3>Check against</h3>
		{#if !form.facts}
			<p class="note">Looking for what the branch was meant to do…</p>
		{:else if form.references.length === 0}
			<p class="note">
				Nothing found: the agent will look for a spec in the commits and the
				repository.
			</p>
		{/if}
		<ul class="references">
			{#each form.references as reference, index (index)}
				<li>
					<label>
						<Switch
							checked={!form.off.has(index)}
							label={`Check against ${referenceTitle(reference)}`}
							onchange={(on) =>
								on ? form.off.delete(index) : form.off.add(index)}
						/>
						<span class="reference">
							{referenceTitle(reference) ||
								(reference.kind === "issue" ? reference.key : "")}
						</span>
					</label>
				</li>
			{/each}
		</ul>
		{#if adding === "issue"}
			<IssuePicker
				{panel}
				addedKeys={addedIssueKeys}
				onadd={(reference) => {
					panel.addReference(reference);
					adding = undefined;
				}}
				oncancel={() => (adding = undefined)}
			/>
		{:else if adding}
			<div class="adding">
				{#if adding === "text"}
					<TextArea
						aria-label="What the change should do"
						placeholder="What the change should do"
						bind:value
					/>
				{:else}
					<TextField
						icon={FileText}
						aria-label="File"
						placeholder="docs/spec.md"
						bind:value
					/>
				{/if}
				<div class="buttons">
					<Button onclick={() => (adding = undefined)}>Cancel</Button>
					<Button onclick={add}>Add</Button>
				</div>
			</div>
		{:else}
			<div class="buttons start-row">
				<Button variant="ghost" onclick={() => (adding = "issue")}>
					Add issue
				</Button>
				<Button variant="ghost" onclick={() => (adding = "file")}>
					Add file
				</Button>
				<Button variant="ghost" onclick={() => (adding = "text")}>
					Add text
				</Button>
			</div>
		{/if}

		<h3>Base</h3>
		{#if !form.facts}
			<p class="note">Reading the branch…</p>
		{:else if form.facts.base}
			<p class="mono">
				{form.facts.base.target} at {form.facts.base.commit.slice(0, 7)} ·
				{form.facts.files} files · +{form.facts.added} −{form.facts.removed}
			</p>
		{:else}
			<p class="note problem">
				This branch has no base: it is its target, or the target is not there.
			</p>
		{/if}

		<h3>Agent</h3>
		<Select
			label="Agent"
			value={form.provider}
			options={panel.providers.map(({ id, title }) => ({
				value: id,
				label: title,
			}))}
			onchange={panel.setStartProvider}
		/>
		{#if panel.models}
			<Select
				label="Model"
				value={form.model ?? ""}
				options={panel.models.choices}
				onchange={(model) => (form.model = model)}
			/>
		{:else if panel.loadingModels}
			<p class="note">Loading models…</p>
		{/if}
		{#if form.facts}
			<ToolsLine {panel} tools={form.facts.tools} />
		{/if}
		{#if form.facts?.skill}
			<Segmented
				label="Instructions"
				value={(form.skill ?? true) ? "skill" : "builtin"}
				options={[
					{ value: "builtin", label: "Built-in" },
					{ value: "skill", label: "code-review skill" },
				]}
				onchange={(choice) => (form.skill = choice === "skill")}
			/>
		{/if}
		{#if !form.secondOpinion}
			<TextArea
				aria-label="What to look at most"
				placeholder="What to look at most (optional)"
				bind:value={form.focus}
			/>
		{/if}
		{#if form.facts?.bypass && form.facts.request?.fork}
			<p class="note problem">
				This request is from a fork and the worktree bypasses permission
				prompts: its text reaches the agent.
			</p>
		{/if}
		<div class="buttons">
			{#if panel.startClosable}
				<Button onclick={panel.closeStart}>Cancel</Button>
			{/if}
			<Button
				type="submit"
				variant="primary"
				disabled={panel.busy || !form.facts?.base || form.provider === ""}
			>
				{form.secondOpinion ? "Start second opinion" : "Start review"}
			</Button>
		</div>
	</form>
{/if}

<style>
.start {
	display: flex;
	flex: 1;
	flex-direction: column;
	gap: var(--spacing-2);
	min-height: 0;
	padding: var(--spacing-4) var(--spacing-3);
	overflow: auto;
}

header {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-1);
}

h2 {
	color: var(--color-text);
	font-size: var(--text-base);
	font-weight: var(--font-weight-medium);
}

h3 {
	margin-top: var(--spacing-3);
	color: var(--color-text-muted);
	font-size: var(--text-xs);
	font-weight: var(--font-weight-medium);
}

.references {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-1_5);
}

.references label {
	display: flex;
	align-items: center;
	gap: var(--spacing-2);
	min-width: 0;
}

.reference {
	overflow: hidden;
	color: var(--color-text-soft);
	font-size: var(--text-sm);
	text-overflow: ellipsis;
	white-space: nowrap;
}

.adding {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-2);
}

.buttons {
	display: flex;
	justify-content: flex-end;
	gap: var(--spacing-1_5);
}

.start-row {
	justify-content: flex-start;
}

.mono {
	color: var(--color-text-soft);
	font-family: var(--font-mono);
	font-size: var(--text-xs);
}

.note {
	color: var(--color-text-muted);
	font-size: var(--text-sm);
}

.problem {
	color: var(--color-state-error);
}
</style>
