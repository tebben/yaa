<script lang="ts">
import { onMount } from "svelte";
import ConnectorCard from "./ConnectorCard.svelte";
import { groupConnectors } from "./connector-groups.ts";
import type { ConnectorsController } from "./connectors.svelte.ts";

// Every connector yaa supports, grouped by category and checked on open,
// each with the projects that use it, which open their settings.
let {
	connectors,
	usedBy,
	onopen,
}: {
	connectors: ConnectorsController;
	usedBy(connector: string): readonly { id: string; name: string }[];
	onopen(project: string): void;
} = $props();

const groups = $derived(groupConnectors(connectors.listed));

onMount(() => connectors.checkAll());
</script>

{#each groups as group (group.title)}
	<section class="flex flex-col gap-2">
		<h2 class="px-3 font-medium text-text">{group.title}</h2>
		{#each group.connectors as connector (connector.id)}
			<ConnectorCard
				{connector}
				{connectors}
				usedBy={usedBy(connector.id)}
				{onopen}
			/>
		{/each}
	</section>
{:else}
	<p class="text-text-muted">No connector plugin is installed.</p>
{/each}
