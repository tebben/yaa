<script lang="ts">
import { Button } from "@yaa/ui";
import { navScroll } from "@yaa/ui/focus";
import type { editor } from "monaco-editor/editor";
import MarkdownOutline from "./MarkdownOutline.svelte";
import "./markdown-text.css";
import {
	attachMarkdown,
	createMarkdownSource,
} from "./markdown-preview.svelte.ts";

type ImageData = { data: string; mime: string };
let {
	model,
	text,
	path,
	toc,
	read,
	fetch,
	open,
}: {
	model?: editor.ITextModel;
	text?: string;
	path: string;
	toc: boolean;
	read: (path: string) => Promise<ImageData>;
	fetch: (url: string) => Promise<ImageData>;
	open: (path: string) => void;
} = $props();

let remote = $state(false);
let content = $state<HTMLElement>();
const source = createMarkdownSource(() => model ?? text ?? "");
const document = $derived(source.document);
const remoteImages = $derived(
	document.images.some((image) => /^https:\/\//i.test(image.href)),
);

const goTo = (id: string) =>
	content?.querySelector(`#${CSS.escape(id)}`)?.scrollIntoView();
</script>

<div class="preview">
	{#if remoteImages && !remote}
		<div class="permission">
			<p>
				Remote images can reveal your IP address to their hosts and any redirect
				hosts.
			</p>
			<Button onclick={() => (remote = true)}>Load remote images</Button>
		</div>
	{/if}
	<div class="body">
		<div class="scroll" data-focus-entry {@attach navScroll}>
			{#key document}
				<div
					class="yaa-prose yaa-markdown"
					{@attach (element) => {
						content = element;
						return () => {
							content = undefined;
						};
					}}
					{@attach attachMarkdown({
						path,
						document,
						remote,
						read,
						fetch,
						open,
					})}
				></div>
			{/key}
		</div>
		{#if toc}
			<MarkdownOutline headings={document.headings} onselect={goTo} />
		{/if}
	</div>
</div>

<style>
.preview,
.body {
	display: flex;
	flex: 1;
	min-height: 0;
}
.preview {
	flex-direction: column;
	min-width: 0;
}
.body {
	min-width: 0;
}
.scroll {
	flex: 1;
	min-width: 0;
	overflow: auto;
}

.scroll:focus {
	outline: none;
}
.permission {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: var(--spacing-2);
	padding: var(--spacing-2);
	border-bottom: 1px solid var(--color-border);
}
.permission p {
	color: var(--color-text-soft);
}
</style>
