<script lang="ts">
import Check from "@lucide/svelte/icons/check";
import { Icon } from "@yaa/ui";

// Where the user is among the questions: a numbered dot for each, joined by
// a line, the ones before checked. A step already passed goes back on click.
let {
	titles,
	at,
	ongo,
}: {
	titles: readonly string[];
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
			class={{ done: index < at, now: index === at }}
			aria-current={index === at ? "step" : undefined}
		>
			<button type="button" disabled={index >= at} onclick={() => ongo(index)}>
				<span class="dot">
					{#if index < at}
						<Icon icon={Check} />
					{:else}
						{index + 1}
					{/if}
				</span>
				<span class="title">{title}</span>
			</button>
		</li>
	{/each}
</ol>

<style>
.steps {
	display: flex;
	align-items: center;
	gap: var(--spacing-2_5);
	padding-bottom: var(--spacing-3);
	border-bottom: 1px solid var(--color-border);
	font-size: var(--text-2xs);
}

li {
	min-width: 0;
	color: var(--color-text-muted);
}

li.done {
	color: var(--color-text-soft);
}

li.now {
	color: var(--color-text);
}

button {
	display: flex;
	align-items: center;
	gap: var(--spacing-2);
	min-width: 0;
	outline-color: var(--color-focus);
}

button:disabled {
	cursor: default;
}

.dot {
	display: grid;
	flex: none;
	place-items: center;
	width: var(--spacing-row);
	height: var(--spacing-row);
	border: 1.5px solid var(--color-border-strong);
	border-radius: 50%;
	font-size: var(--text-3xs);
}

.dot :global(svg) {
	width: var(--spacing-3);
	height: var(--spacing-3);
}

.now .dot {
	border-color: var(--color-accent);
	background: var(--color-accent-soft);
	color: var(--color-accent);
}

.done .dot {
	border-color: var(--color-accent);
	background: var(--color-accent);
	color: var(--color-chrome);
}

.title {
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.line {
	flex: 1;
	min-width: var(--spacing-3);
	height: 1.5px;
	background: var(--color-border-strong);
}
</style>
