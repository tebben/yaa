<script lang="ts">
import Server from "@lucide/svelte/icons/server";
import type { ModelServer } from "@yaa/contracts/model-servers";
import ServerEdit from "./ServerEdit.svelte";
import StatusRow from "./StatusRow.svelte";
import { serverFacts, serverLook } from "./server-labels.ts";
import type { ServersController } from "./servers.svelte.ts";

// One model server on the Agents page: its address, how many models it
// lists, whether it answers, and its form while open.
let {
	server,
	servers,
	open,
	selected,
	ontoggle,
	onselect,
}: {
	server: ModelServer;
	servers: ServersController;
	open: boolean;
	selected: boolean;
	ontoggle: () => void;
	onselect: () => void;
} = $props();

const report = $derived(servers.report(server.id));
</script>

<StatusRow
	icon={Server}
	title={server.name}
	facts={serverFacts(server, report)}
	look={serverLook(report)}
	{open}
	{selected}
	dim={servers.checking(server.id) && report !== undefined}
	{ontoggle}
	{onselect}
>
	{#snippet details()}
		{#if report?.state === "offline"}
			<p class="text-text-soft select-text">{report.problem}</p>
		{/if}
		<ServerEdit {servers} {server} ondone={ontoggle} />
	{/snippet}
</StatusRow>
