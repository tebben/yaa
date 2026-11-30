<script lang="ts">
import Sparkles from "@lucide/svelte/icons/sparkles";
import TriangleAlert from "@lucide/svelte/icons/triangle-alert";
import { operationTitle } from "@yaa/contracts/conflicts";
import { Button, Icon } from "@yaa/ui";
import type { GitPanelController } from "./git-panel.svelte.ts";

// What git stopped in the middle of, and the ways on from there.
let { git }: { git: GitPanelController } = $props();
const state = $derived(git.repo.state);
const operation = $derived(state?.operation);
const waiting = $derived(git.conflicts.files.length);
</script>

{#if state && (operation || waiting > 0)}
	<div class="banner">
		<div class="title">
			<Icon icon={TriangleAlert} class="size-3.5 shrink-0" />
			<strong>{operationTitle(state)}</strong>
			{#if operation?.step != null && operation.total != null}
				<span class="muted">{operation.step} of {operation.total}</span>
			{/if}
		</div>
		{#if operation?.commit}
			<p class="commit" title={operation.subject}>
				{operation.commit}
				{operation.subject}
			</p>
		{/if}
		{#if operation}
			<div class="actions">
				<Button
					variant="primary"
					disabled={git.repo.busy || waiting > 0}
					onclick={git.conflicts.proceed}
				>
					Continue
				</Button>
				{#if operation.kind !== "merge"}
					<Button disabled={git.repo.busy} onclick={git.conflicts.skip}>
						Skip
					</Button>
				{/if}
				<Button disabled={git.repo.busy} onclick={git.conflicts.abort}>
					Abort
				</Button>
			</div>
		{/if}
		{#if waiting > 0}
			<Button
				title="Ask the active chat's agent to resolve them"
				onclick={() => git.conflicts.resolveWithAgent()}
			>
				<Icon icon={Sparkles} class="size-3.5 shrink-0" />
				<span class="label">
					Resolve {waiting === 1 ? "the conflict" : `${waiting} conflicts`} with
					agent
				</span>
			</Button>
			<p class="muted">
				{#if git.conflicts.sent}
					Asked the agent. Review what it changed, then mark each file resolved.
				{:else if operation}
					Continue is available once every conflict is resolved.
				{:else}
					The stash is kept. Resolve the files, then drop it.
				{/if}
			</p>
		{/if}
	</div>
{/if}

<style>
.banner {
	display: flex;
	flex: none;
	flex-direction: column;
	gap: var(--spacing-2);
	margin: var(--spacing-2);
	padding: var(--spacing-2_5);
	border: 1px solid var(--color-border-strong);
	border-radius: var(--radius-panel);
	background: var(--color-raised);
	font-size: var(--text-sm);
}

.title {
	display: flex;
	align-items: center;
	gap: var(--spacing-2);
	color: var(--color-state-attention);
}

strong {
	flex: 1;
	min-width: 0;
	overflow: hidden;
	color: var(--color-text);
	font-weight: var(--font-weight-medium);
	text-overflow: ellipsis;
	white-space: nowrap;
}

.muted {
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}

.commit {
	overflow: hidden;
	color: var(--color-text-muted);
	font-family: var(--font-mono);
	font-size: var(--text-xs);
	text-overflow: ellipsis;
	white-space: nowrap;
}

/* In one row while they fit, and under each other in a narrow panel. */
.actions {
	display: flex;
	flex-wrap: wrap;
	gap: var(--spacing-2);
}

.actions > :global(button) {
	flex: 1 0 auto;
}

.label {
	min-width: 0;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}
</style>
