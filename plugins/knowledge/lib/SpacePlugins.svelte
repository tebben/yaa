<script lang="ts">
import { Check, X } from "@lucide/svelte";
import type { Space } from "@yaa/contracts/kb";
import { IconButton } from "@yaa/ui";
import { accessText } from "../format.ts";
import Group from "./Group.svelte";
import type { Knowledge } from "./knowledge.svelte.ts";

// The plugins that use a space: those the user let in, to take that back,
// and those the user refused, to let in after all.
let { knowledge, space }: { knowledge: Knowledge; space: Space } = $props();

const refused = $derived(
	knowledge.access.filter(
		(ask) => ask.space === space.id && ask.state === "refused",
	),
);
</script>

{#if knowledge.pluginGrants.length + refused.length > 0}
	<Group title="Plugins">
		{#each knowledge.pluginGrants as grant (grant.plugin)}
			<div class="row">
				<span class="text"
					>{grant.plugin} may {accessText(grant.rights, space.name)}</span
				>
				<IconButton
					icon={X}
					label={`Take ${space.name} away from ${grant.plugin}`}
					size="row"
					onclick={() => void knowledge.revoke(space.id, grant.plugin)}
				/>
			</div>
		{/each}
		{#each refused as ask (ask.plugin)}
			<div class="row">
				<span class="text refused"
					>Refused: {ask.plugin} asked to
					{accessText(ask.rights, space.name)}</span
				>
				<IconButton
					icon={Check}
					label={`Let ${ask.plugin} use ${space.name} after all`}
					size="row"
					onclick={() =>
						void knowledge.answerAccess(ask.plugin, space.id, true)}
				/>
			</div>
		{/each}
	</Group>
{/if}

<style>
.row {
	display: flex;
	align-items: center;
	gap: var(--spacing-2);
	padding: var(--spacing-2) var(--spacing-2) var(--spacing-2) var(--spacing-3_5);
}
.text {
	flex: 1;
	min-width: 0;
	color: var(--color-text);
}
.refused {
	color: var(--color-text-muted);
}
</style>
