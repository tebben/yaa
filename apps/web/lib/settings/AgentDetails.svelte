<script lang="ts">
import Download from "@lucide/svelte/icons/download";
import RefreshCw from "@lucide/svelte/icons/refresh-cw";
import SquareTerminal from "@lucide/svelte/icons/square-terminal";
import { Button, Icon } from "@yaa/ui";
import { capabilityLabels, defaultModel } from "./agent-labels.ts";
import type { AgentsController, ListedAgent } from "./agents.svelte.ts";

// What is known of an agent, under its open row, and its steps.
let { agent, agents }: { agent: ListedAgent; agents: AgentsController } =
	$props();

const report = $derived(agents.report(agent.id));
const latest = $derived(agents.latest(agent.id));
const newer = $derived(agents.newer(agent.id));
const signedOut = $derived(report?.state === "signed-out");
</script>

<dl
	class="grid grid-cols-[var(--spacing-form-label)_minmax(0,1fr)] gap-x-3 gap-y-1.5"
>
	{#if report?.state === "connected" || report?.state === "signed-out"}
		<dt class="text-text-muted">Version</dt>
		<dd class="font-mono text-xs text-text-soft select-text">
			{report.version}{#if latest?.state === "found"}
				· latest {latest.version}
			{/if}
		</dd>
	{/if}
	{#if report?.state === "connected"}
		{#if report.account !== undefined}
			<dt class="text-text-muted">Account</dt>
			<dd class="text-text-soft select-text">{report.account}</dd>
		{/if}
		<dt class="text-text-muted">Default model</dt>
		<dd class="text-text-soft">
			{defaultModel(report) ?? "None"} · {report.models.length}
			{report.models.length === 1 ? "model" : "models"}
		</dd>
	{/if}
	{#if report?.state === "signed-out"}
		<dt class="text-text-muted">Sign in</dt>
		<dd class="text-text-soft select-text">{report.how}</dd>
	{:else if report?.state === "missing" || report?.state === "failed"}
		<dt class="text-text-muted">Problem</dt>
		<dd class="whitespace-pre-wrap text-text-soft select-text">
			{report.problem}
		</dd>
	{/if}
	<dt class="text-text-muted">Supports</dt>
	<dd class="text-text-soft">
		{capabilityLabels(agent.capabilities) || "Chat only"}
	</dd>
	{#if agent.update !== undefined}
		<dt class="text-text-muted">Update command</dt>
		<dd class="font-mono text-xs text-text-soft select-text">
			{agent.update.command}
		</dd>
	{/if}
	{#if latest?.state === "failed"}
		<dt class="text-text-muted">Latest version</dt>
		<dd class="text-text-soft select-text">{latest.problem}</dd>
	{/if}
</dl>
<div class="flex flex-wrap gap-2 pt-1">
	{#if newer !== undefined && !agents.updating(agent.id)}
		<Button
			variant="primary"
			disabled={!agents.canRunCommands}
			title={agents.canRunCommands ? undefined : "Open a worktree first"}
			onclick={() => void agents.update(agent.id)}
		>
			<Icon icon={Download} class="size-3.5" />Update to {newer}
		</Button>
	{/if}
	{#if signedOut && agent.login !== undefined}
		<Button
			disabled={!agents.canRunCommands}
			title={agents.canRunCommands ? undefined : "Open a worktree first"}
			onclick={() => void agents.signIn(agent.id)}
		>
			<Icon icon={SquareTerminal} class="size-3.5" />Sign in in a terminal
		</Button>
	{/if}
	<Button
		disabled={agents.checking(agent.id)}
		onclick={() => void agents.check(agent.id)}
	>
		<Icon icon={RefreshCw} class="size-3.5" />Check again
	</Button>
</div>
