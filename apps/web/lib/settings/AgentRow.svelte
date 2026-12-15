<script lang="ts">
import Bot from "@lucide/svelte/icons/bot";
import Download from "@lucide/svelte/icons/download";
import LoaderCircle from "@lucide/svelte/icons/loader-circle";
import SquareTerminal from "@lucide/svelte/icons/square-terminal";
import { Button, Icon } from "@yaa/ui";
import { InstallLink } from "../doctor/index.ts";
import AgentDetails from "./AgentDetails.svelte";
import { agentFacts, agentLook } from "./agent-labels.ts";
import type { AgentsController, ListedAgent } from "./agents.svelte.ts";
import StatusRow from "./StatusRow.svelte";

// One agent on the Agents page: what the last check found, the step it
// needs, and under it, while open, the rest of what is known of it
// (docs/spec/05-agents-chat.md, Agents page).
let {
	agent,
	agents,
	anyConnected,
	onselect,
}: {
	agent: ListedAgent;
	agents: AgentsController;
	anyConnected: boolean;
	onselect: () => void;
} = $props();

const report = $derived(agents.report(agent.id));
const checking = $derived(agents.checking(agent.id));
const newer = $derived(agents.newer(agent.id));
const updating = $derived(agents.updating(agent.id));
const canSignIn = $derived(
	report?.state === "signed-out" &&
		agent.login !== undefined &&
		agents.canRunCommands,
);
</script>

<StatusRow
	icon={agent.icon ?? Bot}
	title={agent.title}
	facts={agentFacts(report)}
	look={agentLook(report, anyConnected)}
	open={agents.open === agent.id}
	selected={agents.selected === agent.id}
	dim={checking && report !== undefined}
	ontoggle={() => agents.toggle(agent.id)}
	{onselect}
>
	{#snippet action()}
		{#if updating}
			<span class="flex items-center gap-1.5 text-sm text-state-running">
				<Icon icon={LoaderCircle} spin class="size-3.5" />Updating
			</span>
		{:else if newer !== undefined && agents.canRunCommands}
			<Button onclick={() => void agents.update(agent.id)}>
				<Icon icon={Download} class="size-3.5" />Update to {newer}
			</Button>
		{:else if canSignIn}
			<Button onclick={() => void agents.signIn(agent.id)}>
				<Icon icon={SquareTerminal} class="size-3.5" />Sign in
			</Button>
		{:else if report?.state === "missing" && agent.install !== undefined}
			<InstallLink url={agent.install} />
		{/if}
	{/snippet}
	{#snippet details()}
		<AgentDetails {agent} {agents} />
	{/snippet}
</StatusRow>
