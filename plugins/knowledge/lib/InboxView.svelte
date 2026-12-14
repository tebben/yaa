<script lang="ts">
import { Check, Pencil, Trash } from "@lucide/svelte";
import { Button, Page } from "@yaa/ui";
import { appliesText } from "../format.ts";
import AccessAsks from "./AccessAsks.svelte";
import FactEditor from "./FactEditor.svelte";
import Group from "./Group.svelte";
import type { Knowledge } from "./knowledge.svelte.ts";
import type { SectionKeys } from "./section-keys.svelte.ts";

// Plugins' asks for spaces, and facts agents proposed with kb_remember:
// none reaches an agent until accepted. Edit opens one in its place, to fix
// it before accepting.
let { knowledge, keys }: { knowledge: Knowledge; keys: SectionKeys } = $props();
let editing = $state<number | undefined>(undefined);
</script>

<Page
	title="Inbox"
	description="what plugins asked to use and agents asked to remember; nothing happens until you allow it"
>
	<AccessAsks {knowledge} />
	{#if knowledge.inbox.length > 0}
		<Group title="Proposed" detail={String(knowledge.inbox.length)}>
			{#each knowledge.inbox as fact (fact.id)}
				{#if editing === fact.id}
					<FactEditor
						{knowledge}
						{keys}
						{fact}
						space={fact.space}
						onclose={() => {
							editing = undefined;
						}}
					/>
				{:else}
					<article class="proposal">
						<div class="by">
							{fact.author} · for {knowledge.spaceName(fact.space)}
						</div>
						<h3 class="title">{fact.title}</h3>
						<p class="body">{fact.body}</p>
						<div class="applies">
							Applies to {appliesText(fact.appliesTo, knowledge.projectName)}
						</div>
						<div class="buttons">
							<Button
								variant="primary"
								onclick={() => void knowledge.acceptFact(fact.id)}
								><Check size={14} /> Accept</Button
							>
							<Button
								onclick={() => {
									editing = fact.id;
								}}
								><Pencil size={14} /> Edit</Button
							>
							<Button
								variant="ghost"
								onclick={() => void knowledge.deleteFact(fact.id)}
								><Trash size={14} /> Dismiss</Button
							>
						</div>
					</article>
				{/if}
			{/each}
		</Group>
	{:else if knowledge.waitingAccess.length === 0}
		<p class="empty">Nothing to review.</p>
	{/if}
</Page>

<style>
.proposal {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-1);
	padding: var(--spacing-3) var(--spacing-3_5);
}
.by,
.applies {
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
.title {
	margin: 0;
	font-size: var(--text-base);
	font-weight: var(--font-weight-medium);
}
.body {
	margin: 0;
	color: var(--color-text-soft);
	font-size: var(--text-sm);
	white-space: pre-wrap;
}
.buttons {
	display: flex;
	gap: var(--spacing-2);
	margin-top: var(--spacing-1_5);
}
.empty {
	margin: 0;
	color: var(--color-text-muted);
}
</style>
