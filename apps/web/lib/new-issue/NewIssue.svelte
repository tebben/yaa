<script lang="ts">
import type { AgentsController } from "../settings/index.ts";
import NewIssueChips from "./NewIssueChips.svelte";
import NewIssueFacts from "./NewIssueFacts.svelte";
import NewIssueFoot from "./NewIssueFoot.svelte";
import NewIssueNotes from "./NewIssueNotes.svelte";
import NewIssueQuote from "./NewIssueQuote.svelte";
import NewIssueText from "./NewIssueText.svelte";
import type { NewIssueController } from "./new-issue.svelte.ts";

// The New issue form over the window (docs/spec/04-connectors.md, New issue).
let {
	form,
	projects,
	agents,
	keys,
	openSettings,
	openProjectSettings,
	copy,
}: {
	form: NewIssueController;
	projects: readonly { id: string; name: string }[];
	agents: AgentsController;
	keys: (command: string) => readonly string[];
	openSettings: (page: string) => void;
	openProjectSettings: (project: string) => void;
	copy: (text: string) => void;
} = $props();
</script>

{#if form.project !== undefined}
	{@const project = form.project}
	<div
		class="fixed inset-0 z-50 flex justify-center bg-chrome/60 pt-palette-offset"
		role="presentation"
		onpointerdown={(event) => {
			if (event.target === event.currentTarget) form.close();
		}}
	>
		<div
			class="flex h-fit max-h-[calc(100vh_-_2_*_var(--spacing-palette-offset))] w-new-issue max-w-[calc(100vw_-_2_*_var(--spacing-modal-inset))] flex-col overflow-hidden rounded-overlay border border-border-strong bg-overlay shadow-overlay"
			role="dialog"
			aria-modal="true"
			aria-label="New issue"
		>
			<NewIssueChips {form} {projects} />
			{#if form.tracker.kind === "none"}
				<p class="px-3 py-4 text-text-soft">
					This project has no issue tracker, so New issue is unavailable.
					<button
						type="button"
						class="text-accent hover:underline"
						onclick={() => {
							form.close();
							openProjectSettings(project);
						}}
					>
						Choose one in its settings
					</button>
				</p>
			{:else if form.tracker.kind === "failed"}
				<p class="px-3 py-4 text-state-error">{form.tracker.message}</p>
			{:else}
				<!-- A form taller than the window scrolls between its chips and its foot. -->
				<div class="flex min-h-0 flex-col overflow-y-auto">
					<NewIssueText {form} />
					<NewIssueQuote {form} />
					<NewIssueFacts {form} />
					<NewIssueNotes
						{form}
						{copy}
						signIn={() => {
							form.close();
							openSettings("connectors");
						}}
					/>
				</div>
				<NewIssueFoot {form} {agents} {keys} />
			{/if}
		</div>
	</div>
{/if}
