<script lang="ts">
import type { DocumentContent } from "@yaa/contracts/kb";
import { untrack } from "svelte";
import type { Shown } from "../format.ts";
import { seekTerms } from "../table.ts";
import DetailsPane from "./DetailsPane.svelte";
import FindBar from "./FindBar.svelte";
import type { Knowledge } from "./knowledge.svelte.ts";
import MatchStrip from "./MatchStrip.svelte";
import type { SectionKeys } from "./section-keys.svelte.ts";
import ViewerBar from "./ViewerBar.svelte";
import ViewerBody from "./ViewerBody.svelte";
import ViewerStrip from "./ViewerStrip.svelte";
import { createViewer } from "./viewer.svelte.ts";

// How wide the viewer is before Details shows beside the document.
const BOTH_WIDTH = 1300;

// A document beside the table or in reading mode: its bar, how far it is
// read, then the document, with its Details beside it when there is room,
// else on the Details tab. Opened from search results, it marks the
// search's words from the passage's page on. One viewer per document: the
// parent keys it.
let {
	knowledge,
	keys,
	content,
	shown,
	query,
	reading,
}: {
	knowledge: Knowledge;
	keys: SectionKeys;
	content: DocumentContent;
	shown: Shown;
	// The search the document was opened from, or "".
	query: string;
	reading: boolean;
} = $props();

const viewer = untrack(() => createViewer(content, shown.page));
$effect(() => () => viewer.dispose());
let width = $state(0);
const both = $derived(width >= BOTH_WIDTH);
const details = $derived(shown.details && !both);
$effect(() => {
	if (!viewer.ready || query === "") return;
	const terms = seekTerms(query);
	const page = shown.page;
	untrack(() => void viewer.find.seek(terms, page));
});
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
	{#if query !== "" && !details && !keys.finding && viewer.find.total > 0}
		<MatchStrip find={viewer.find} />
	{/if}
	<div class="main">
		{#if details}
			{#key content.document}
				<DetailsPane {knowledge} {keys} {content} side={false} />
			{/key}
		{:else}
			<div class="document">
				<ViewerBody
					{knowledge}
					{content}
					{viewer}
					page={shown.page}
					{reading}
				/>
				{#if keys.finding}
					<FindBar find={viewer.find} onclose={closeFind} />
				{/if}
			</div>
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
	display: flex;
	flex: 1;
	min-height: 0;
}
.document {
	position: relative;
	display: flex;
	flex: 1;
	min-width: 0;
}
</style>
