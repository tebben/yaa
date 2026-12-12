<script lang="ts">
import { Check, Pencil, Trash } from "@lucide/svelte";
import { Button } from "@yaa/ui";
import { appliesText, count } from "../format.ts";
import type { Knowledge } from "./knowledge.svelte.ts";
import ViewHead from "./ViewHead.svelte";

// Facts agents proposed with kb_remember: none counts until accepted.
let { knowledge }: { knowledge: Knowledge } = $props();

const edit = (id: number) => {
	knowledge.go({ kind: "facts" });
	knowledge.edit(id);
};
</script>

<ViewHead
	title="Inbox"
	detail={count(knowledge.inbox.length, "proposed fact", "proposed facts")}
/>
<div class="inbox">
	{#each knowledge.inbox as fact (fact.id)}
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
				<Button onclick={() => edit(fact.id)}><Pencil size={14} /> Edit</Button>
				<Button
					variant="ghost"
					onclick={() => void knowledge.deleteFact(fact.id)}
					><Trash size={14} /> Dismiss</Button
				>
			</div>
		</article>
	{:else}
		<p class="empty">
			Nothing to review. When an agent asks to remember something, it waits here
			until you accept it.
		</p>
	{/each}
</div>

<style>
.inbox {
	flex: 1;
	width: 100%;
	max-width: var(--spacing-reading);
	min-height: 0;
	margin: 0 auto;
	padding: var(--spacing-4);
	overflow-y: auto;
}
.proposal {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-1_5);
	margin-bottom: var(--spacing-2);
	padding: var(--spacing-3) var(--spacing-3_5);
	border: 1px solid var(--color-border);
	border-radius: var(--radius-control);
	background: var(--color-menu);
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
	margin-top: var(--spacing-1);
}
.empty {
	color: var(--color-text-muted);
	font-size: var(--text-sm);
}
</style>
