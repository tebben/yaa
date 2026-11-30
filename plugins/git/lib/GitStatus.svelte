<script lang="ts">
import LoaderCircle from "@lucide/svelte/icons/loader-circle";
import { Button, Icon } from "@yaa/ui";
import type { GitPanelController } from "./git-panel.svelte.ts";

// The fetch or push under way with the end of its output, and what failed.
let { git, onterminal }: { git: GitPanelController; onterminal: () => void } =
	$props();
const doing = { fetch: "Fetching", push: "Pushing", pull: "Pulling" } as const;
const task = $derived(git.repo.task);
</script>

{#if task}
	<div class="status">
		<div class="line">
			<Icon icon={LoaderCircle} class="size-3.5 animate-spin" />
			<span class="doing">{doing[task.kind]}</span>
			<Button variant="ghost" onclick={git.repo.cancel}>Cancel</Button>
		</div>
		{#if task.output}
			<pre>{task.output.split("\n").slice(-3).join("\n")}</pre>
		{/if}
	</div>
{:else if git.problem}
	<div class="status">
		<p class="problem" role="alert">{git.problem}</p>
		<!-- Git run by yaa cannot ask for a password; a terminal can. -->
		{#if git.repo.problem}
			<div><Button onclick={onterminal}>Open a terminal</Button></div>
		{/if}
	</div>
{/if}

<style>
.status {
	display: flex;
	flex: none;
	flex-direction: column;
	gap: var(--spacing-2);
	max-height: 40%;
	overflow: auto;
	padding: var(--spacing-2) var(--spacing-3);
	font-size: var(--text-sm);
}

.line {
	display: flex;
	align-items: center;
	gap: var(--spacing-2);
}

.doing {
	flex: 1;
}

pre {
	overflow: hidden;
	color: var(--color-text-muted);
	font-family: var(--font-mono);
	font-size: var(--text-xs);
	white-space: pre-wrap;
	overflow-wrap: anywhere;
}

.problem {
	color: var(--color-state-error);
	white-space: pre-wrap;
	overflow-wrap: anywhere;
}
</style>
