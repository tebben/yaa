<script lang="ts">
import type { Block } from "@yaa/contracts/kb";

// A document's headings, two levels deep; a press scrolls to one.
let {
	blocks,
	root,
}: { blocks: readonly Block[]; root: HTMLElement | undefined } = $props();

const headings = $derived(
	blocks.filter((block) => block.type === "heading" && block.level <= 2),
);
const go = (text: string) => {
	const found = [
		...(root?.querySelectorAll("h1, h2, h3, h4, h5, h6") ?? []),
	].find((heading) => heading.textContent?.trim() === text.trim());
	found?.scrollIntoView({ block: "start" });
};
</script>

{#if headings.length > 0}
	<nav class="outline" aria-label="Contents">
		<h3>Contents</h3>
		{#each headings as heading, index (index)}
			<button
				type="button"
				class={["entry", { sub: heading.level > 1 }]}
				onclick={() => go(heading.text)}
			>
				{heading.text}
			</button>
		{/each}
	</nav>
{/if}

<style>
.outline {
	flex: none;
	width: var(--spacing-outline);
	padding: var(--spacing-3) var(--spacing-2);
	overflow: auto;
	border-right: 1px solid var(--color-border);
	font-size: var(--text-xs);
}
h3 {
	margin: 0;
	padding: var(--spacing-1) var(--spacing-2) var(--spacing-1_5);
	color: var(--color-text-muted);
	font-size: var(--text-2xs);
	font-weight: var(--font-weight-medium);
	letter-spacing: 0.06em;
	text-transform: uppercase;
}
.entry {
	display: block;
	width: 100%;
	padding: var(--spacing-0_5) var(--spacing-2);
	overflow: hidden;
	border: 0;
	border-radius: var(--radius-chip);
	background: transparent;
	color: var(--color-text-soft);
	font: inherit;
	text-align: left;
	text-overflow: ellipsis;
	white-space: nowrap;
	cursor: pointer;
}
.entry:hover {
	background: var(--color-hover);
}
.sub {
	padding-left: var(--spacing-4_5);
	color: var(--color-text-muted);
}
</style>
