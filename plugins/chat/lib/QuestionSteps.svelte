<script lang="ts">
import Check from "@lucide/svelte/icons/check";
import { Icon, TooltipButton } from "@yaa/ui";

// Where the user is among the questions: a numbered marker for each, joined
// by a line, the ones `done` checked. The question itself shows below, in
// the card; each marker names it in its tooltip. A marker goes to its step
// up to `reach`. With many steps the markers scroll.
let {
	titles,
	done,
	reach,
	at,
	ongo,
}: {
	titles: readonly string[];
	done: readonly boolean[];
	reach: number;
	at: number;
	ongo: (step: number) => void;
} = $props();
</script>

<ol class="steps" aria-label="Questions">
	{#each titles as title, index (index)}
		{#if index > 0}
			<li class="line" aria-hidden="true"></li>
		{/if}
		<li
			class={{
				done: done[index] && index !== at,
				now: index === at,
			}}
		>
			<TooltipButton
				label={`${index + 1}. ${title}`}
				shortcut={undefined}
				side="top"
				class="marker"
				aria-label={`Question ${index + 1}: ${title}`}
				aria-current={index === at ? "step" : undefined}
				aria-disabled={index > reach}
				onclick={() => {
					if (index <= reach) ongo(index);
				}}
			>
				{#if done[index] && index !== at}
					<Icon icon={Check} />
				{:else}
					{index + 1}
				{/if}
			</TooltipButton>
		</li>
	{/each}
</ol>

<style>
.steps {
	display: flex;
	align-items: center;
	justify-content: safe center;
	gap: var(--spacing-1_5);
	overflow-x: auto;
	padding-bottom: var(--spacing-3);
	border-bottom: 1px solid var(--color-border);
	scrollbar-width: none;
}

li {
	flex: none;
	color: var(--color-text-muted);
}

.steps :global(.marker) {
	display: grid;
	place-items: center;
	width: var(--spacing-row);
	height: var(--spacing-row);
	border: 1.5px solid var(--color-border-strong);
	border-radius: 50%;
	font-size: var(--text-xs);
	font-variant-numeric: tabular-nums;
	outline-color: var(--color-focus);
}

.steps :global(.marker[aria-disabled="true"]) {
	cursor: default;
}

.steps :global(.marker svg) {
	width: var(--spacing-3);
	height: var(--spacing-3);
}

.now :global(.marker) {
	border-color: var(--color-accent);
	background: var(--color-accent-soft);
	color: var(--color-accent);
}

.done :global(.marker) {
	border-color: var(--color-accent);
	background: var(--color-accent);
	color: var(--color-chrome);
}

.line {
	flex: 0 1 calc(var(--spacing-4) * 2);
	min-width: var(--spacing-3);
	height: 1.5px;
	background: var(--color-border-strong);
}
</style>
