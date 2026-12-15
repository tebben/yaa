<script lang="ts">
import Plus from "@lucide/svelte/icons/plus";
import { Icon, IconButton } from "@yaa/ui";
import { onMount } from "svelte";
import type { Attachment } from "svelte/attachments";
import AgentRow from "./AgentRow.svelte";
import type { AgentsController } from "./agents.svelte.ts";
import ServerEdit from "./ServerEdit.svelte";
import ServerRow from "./ServerRow.svelte";
import SettingsGroup from "./SettingsGroup.svelte";
import type { ServersController } from "./servers.svelte.ts";

// Every agent yaa supports and every model server the user added, each
// checked anew when the page opens (docs/spec/05-agents-chat.md, Agents
// page).
let {
	agents,
	servers,
}: { agents: AgentsController; servers: ServersController } = $props();

onMount(() => {
	agents.checkAll();
	servers.checkAll();
});

// A new server starts at its address, with the whole form in sight.
const focusAddress: Attachment<HTMLElement> = (node) => {
	node.querySelector("input")?.focus({ preventScroll: true });
	node.scrollIntoView({ block: "nearest" });
};

const anyConnected = $derived(
	agents.listed.some(({ id }) => agents.report(id)?.state === "connected"),
);
</script>

<SettingsGroup title="Agents">
	{#each agents.listed as agent (agent.id)}
		<AgentRow
			{agent}
			{agents}
			{anyConnected}
			onselect={() => {
				agents.selected = agent.id;
				servers.selected = undefined;
			}}
		/>
	{:else}
		<p class="px-3 py-2 text-text-muted">No agent provider is installed.</p>
	{/each}
</SettingsGroup>
<SettingsGroup title="Model servers">
	{#snippet end()}
		<IconButton
			icon={Plus}
			label="Add server"
			onclick={() => servers.toggle("new")}
		/>
	{/snippet}
	{#each servers.listed as server (server.id)}
		<ServerRow
			{server}
			{servers}
			open={servers.open === server.id}
			selected={servers.selected === server.id}
			ontoggle={() => servers.toggle(server.id)}
			onselect={() => {
				servers.selected = server.id;
				agents.selected = undefined;
			}}
		/>
	{/each}
	{#if servers.open === "new"}
		<div class="new-server text-sm" {@attach focusAddress}>
			<ServerEdit {servers} ondone={() => servers.toggle("new")} />
		</div>
	{:else if servers.listed.length === 0}
		<button
			type="button"
			class="yaa-row flex h-card-row items-center gap-3 px-3 text-left text-sm text-text-muted outline-none"
			onclick={() => servers.toggle("new")}
		>
			<Icon icon={Plus} class="size-4" />Add server
		</button>
	{/if}
</SettingsGroup>

<style>
/* Set in to the rows' names, past their icons. */
.new-server {
	padding: var(--spacing-3) var(--spacing-3) var(--spacing-3)
		calc(var(--spacing-3) * 2 + var(--spacing-4));
}
</style>
