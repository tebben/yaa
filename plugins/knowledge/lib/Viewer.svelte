<script lang="ts">
import type { DocumentContent } from "@yaa/contracts/kb";
import { untrack } from "svelte";
import type { Shown } from "../format.ts";
import DetailsPane from "./DetailsPane.svelte";
import FindBar from "./FindBar.svelte";
import type { Knowledge } from "./knowledge.svelte.ts";
import type { SectionKeys } from "./section-keys.svelte.ts";
import ViewerBar from "./ViewerBar.svelte";
import ViewerBody from "./ViewerBody.svelte";
import ViewerStrip from "./ViewerStrip.svelte";
import { createViewer } from "./viewer.svelte.ts";

// How wide the viewer is before Details shows beside the document.
const BOTH_WIDTH = 1300;

// A document beside the table or in reading mode: its bar, how far it is
// read, then the document, with its Details beside it when there is room,
// else on the Details tab. One viewer per document: the parent keys it.
let {
	knowledge,
	keys,
	content,
	shown,
	reading,
}: {
	knowledge: Knowledge;
	keys: SectionKeys;
	content: DocumentContent;
	shown: Shown;
	reading: boolean;
} = $props();

const viewer = untrack(() => createViewer(content, shown.page));
$effect(() => () => viewer.dispose());
let width = $state(0);
const both = $derived(width >= BOTH_WIDTH);
const details = $derived(shown.details && !both);
const closeFind = () => {
	keys.finding = false;
	viewer.find.close();
};
</script>

<div class="viewer" bind:clientWidth={width}>
	<ViewerBar
		{knowledge}
		{keys}
		{content}
		{viewer}
		details={shown.details}
		{both}
		{reading}
	/>
	<ViewerStrip {knowledge} document={content.document} />
	<div class="main">
		{#if details}
			{#key content.document}
				<DetailsPane {knowledge} {keys} {content} side={false} />
			{/key}
		{:else}
			<ViewerBody {knowledge} {content} {viewer} page={shown.page} {reading} />
			{#if keys.finding}
				<FindBar find={viewer.find} onclose={closeFind} />
			{/if}
			{#if both}
				{#key content.document}
					<DetailsPane {knowledge} {keys} {content} side />
				{/key}
			{/if}
		{/if}
	</div>
</div>

<style>
.viewer {
	display: flex;
	flex: 1;
	flex-direction: column;
	min-width: 0;
	min-height: 0;
}
.main {
	position: relative;
	display: flex;
	flex: 1;
	min-height: 0;
}
</style>
