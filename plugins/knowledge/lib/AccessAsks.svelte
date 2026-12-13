<script lang="ts">
import { Check, X } from "@lucide/svelte";
import { Button } from "@yaa/ui";
import { accessText } from "../format.ts";
import Group from "./Group.svelte";
import type { Knowledge } from "./knowledge.svelte.ts";

// Plugins' asks to use spaces they do not own. Allowing grants what was
// asked; refusing keeps the ask, so the plugin does not ask again.
let { knowledge }: { knowledge: Knowledge } = $props();
</script>

{#if knowledge.waitingAccess.length > 0}
	<Group title="Access" detail={String(knowledge.waitingAccess.length)}>
		{#each knowledge.waitingAccess as ask (`${ask.plugin} ${ask.space}`)}
			<article class="ask">
				<h3 class="title">
					{ask.plugin} asks to
					{accessText(ask.rights, knowledge.spaceName(ask.space))}
				</h3>
				{#if ask.reason !== ""}
					<p class="reason">{ask.reason}</p>
				{/if}
				<div class="buttons">
					<Button
						variant="primary"
						onclick={() =>
							void knowledge.answerAccess(ask.plugin, ask.space, true)}
						><Check size={14} /> Allow</Button
					>
					<Button
						variant="ghost"
						onclick={() =>
							void knowledge.answerAccess(ask.plugin, ask.space, false)}
						><X size={14} /> Refuse</Button
					>
				</div>
			</article>
		{/each}
	</Group>
{/if}

<style>
.ask {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-1);
	padding: var(--spacing-3) var(--spacing-3_5);
}
.title {
	margin: 0;
	font-size: var(--text-base);
	font-weight: var(--font-weight-medium);
}
.reason {
	margin: 0;
	color: var(--color-text-soft);
	font-size: var(--text-sm);
}
.buttons {
	display: flex;
	gap: var(--spacing-2);
	margin-top: var(--spacing-1_5);
}
</style>
