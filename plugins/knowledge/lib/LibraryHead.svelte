<script lang="ts">
import { Search, X } from "@lucide/svelte";
import type { Space } from "@yaa/contracts/kb";
import { IconButton, Kbd } from "@yaa/ui";
import AddSourceMenu from "./AddSourceMenu.svelte";
import type { Knowledge } from "./knowledge.svelte.ts";
import type { SectionKeys } from "./section-keys.svelte.ts";
import UploadButton from "./UploadButton.svelte";

// The table's head: the search field, then Upload and Add source.
let {
	knowledge,
	keys,
	space,
	query,
}: {
	knowledge: Knowledge;
	keys: SectionKeys;
	space: Space | undefined;
	query: string;
} = $props();
// A narrow field says only "Search".
const SHORT_FIELD = 170;
let fieldWidth = $state(0);
</script>

<div class="head">
	<label class="field" bind:clientWidth={fieldWidth}>
		<Search size={14} />
		<input
			type="search"
			placeholder={fieldWidth < SHORT_FIELD
				? "Search"
				: space === undefined
					? "Search all spaces"
					: "Search this space"}
			aria-label={space === undefined
				? "Search all spaces"
				: `Search ${space.name}`}
			value={query}
			oninput={(event) => knowledge.setQuery(event.currentTarget.value)}
			onkeydown={keys.searchKeys}
			{@attach keys.searchField}
		>
		{#if query !== ""}
			<IconButton
				icon={X}
				label="Clear the search"
				size="row"
				onclick={() => knowledge.setQuery("")}
			/>
		{:else}
			<Kbd keys={keys.keys("knowledge.search")} />
		{/if}
	</label>
	{#if space !== undefined}
		<UploadButton {knowledge} {keys} {space} />
		<AddSourceMenu {knowledge} {keys} />
	{/if}
</div>

<style>
.head {
	display: flex;
	flex: none;
	align-items: center;
	gap: var(--spacing-2);
	height: calc(var(--spacing-panel-header) + var(--spacing-2));
	padding: 0 var(--spacing-2);
	border-bottom: 1px solid var(--color-border);
	background: var(--color-panel-header);
}
.field {
	display: flex;
	flex: 1;
	align-items: center;
	gap: var(--spacing-2);
	min-width: 0;
	height: calc(var(--spacing-control) + 2px);
	padding: 0 var(--spacing-1) 0 var(--spacing-2);
	border: 1px solid var(--color-border-strong);
	border-radius: var(--radius-control);
	background: var(--color-raised);
	color: var(--color-text-muted);
}
.field:focus-within {
	border-color: var(--color-focus);
}
input {
	flex: 1;
	min-width: 0;
	border: 0;
	background: transparent;
	color: var(--color-text);
	font-size: var(--text-sm);
	outline: none;
}
input::-webkit-search-cancel-button {
	display: none;
}
</style>
