<script lang="ts">
import type { PanelProps } from "@yaa/plugin-api/ui";
import { untrack } from "svelte";
import AbsenceCard from "./AbsenceCard.svelte";
import ChecksSection from "./ChecksSection.svelte";
import CreateForm from "./CreateForm.svelte";
import { createPullRequestPanel } from "./pull-request-panel.svelte.ts";
import RequestFoot from "./RequestFoot.svelte";
import RequestHeader from "./RequestHeader.svelte";

// The pull or merge request of the worktree's branch: create it, follow its
// checks, and merge it (docs/spec/06-git-review-pr.md). The git panel shows
// the branch's steps; this one folds while there is nothing to request.
let { panel }: PanelProps = $props();
const context = untrack(() => panel);
const pr = createPullRequestPanel(context);
const request = $derived(pr.source.request);
const absence = $derived(pr.source.absence);
</script>

<section class="pr" aria-label={pr.source.terms.singular}>
	{#if request}
		<RequestHeader {request} />
		<ChecksSection {pr} checks={request.checks} />
		<RequestFoot {pr} keys={context.commands.keysFor} />
	{:else if request === null}
		<CreateForm {pr} keys={context.commands.keysFor} />
	{:else if absence.kind === "loading"}
		<p class="note">Reading the request…</p>
	{:else}
		<AbsenceCard {absence} terms={pr.source.terms} onsignin={pr.signIn} />
	{/if}
</section>

<style>
.pr {
	display: flex;
	flex-direction: column;
	height: 100%;
	min-height: 0;
}
.note {
	padding: var(--spacing-3);
	color: var(--color-text-muted);
}
</style>
