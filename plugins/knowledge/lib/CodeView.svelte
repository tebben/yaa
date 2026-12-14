<script lang="ts">
import { CodeBlock } from "@yaa/ui";

// A code or text file, highlighted for its language, its lines numbered.
let { text, language }: { text: string; language: string } = $props();
</script>

<div class="code"><CodeBlock code={text} {language} numbered /></div>

<style>
.code {
	flex: 1;
	min-height: 0;
	overflow: auto;
	background: var(--color-surface);
	color: var(--color-text-soft);
	font-family: var(--font-mono);
	font-size: var(--text-xs);
	line-height: var(--leading-tight);
}
.code :global(pre) {
	margin: 0;
	padding: var(--spacing-2_5) var(--spacing-3) var(--spacing-2_5) 0;
}
</style>
