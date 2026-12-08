<script lang="ts">
import LoaderCircle from "@lucide/svelte/icons/loader-circle";
import { Button, Icon } from "@yaa/ui";
import type { PullRequestPanel } from "./pull-request-panel.svelte.ts";

// The push before a create, as the git panel shows it: the end of git's and
// its hooks' output while it runs, and what failed, line by line, with a
// terminal to fix what git could not ask about.
let { pr }: { pr: PullRequestPanel } = $props();
</script>

{#if pr.pushing}
	<div class="status">
		<div class="line">
			<Icon icon={LoaderCircle} spin class="size-3.5" />
			<span class="doing">Pushing</span>
			<Button variant="ghost" onclick={pr.cancelPush}>Cancel</Button>
		</div>
		{#if pr.pushing.output}
			<pre>{pr.pushing.output.split("\n").slice(-3).join("\n")}</pre>
		{/if}
	</div>
{:else if pr.problem}
	<div class="status">
		<p class="problem" role="alert">{pr.problem}</p>
		{#if pr.pushFailed}
			<div><Button onclick={pr.openTerminal}>Open a terminal</Button></div>
		{/if}
	</div>
{/if}

<style>
.status {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-2);
	max-height: 40vh;
	overflow: auto;
	font-size: var(--text-xs);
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
	color: var(--color-text-muted);
	font-family: var(--font-mono);
	white-space: pre-wrap;
	overflow-wrap: anywhere;
}
.problem {
	color: var(--color-state-error);
	white-space: pre-wrap;
	overflow-wrap: anywhere;
}
</style>
