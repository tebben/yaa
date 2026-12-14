<script lang="ts">
import { ChevronDown, ClipboardPaste, Upload } from "@lucide/svelte";
import type { Space } from "@yaa/contracts/kb";
import { Menu } from "@yaa/ui";
import type { Knowledge } from "./knowledge.svelte.ts";
import type { SectionKeys } from "./section-keys.svelte.ts";

// Upload opens the system's file picker; its arrow pastes text instead.
let {
	knowledge,
	keys,
	space,
}: { knowledge: Knowledge; keys: SectionKeys; space: Space } = $props();
let open = $state(false);
</script>

<div class="split">
	<button
		type="button"
		class="upload"
		title="Upload files (u)"
		onclick={() => void knowledge.uploadFiles(space.id)}
	>
		<Upload size={14} />
		Upload
	</button>
	<Menu
		icon={ChevronDown}
		look="primary"
		label="More ways to upload"
		items={[{ value: "paste", label: "Paste text", icon: ClipboardPaste }]}
		value=""
		{open}
		onopenchange={(next) => {
			open = next;
		}}
		onselect={() => {
			keys.sheet = { kind: "paste", text: "" };
		}}
		side="bottom"
		align="end"
	/>
</div>

<style>
.split {
	display: flex;
	flex: none;
	gap: 1px;
}
.split :global(button:last-child) {
	width: var(--spacing-control);
	border-top-left-radius: 0;
	border-bottom-left-radius: 0;
}
.upload {
	display: inline-flex;
	align-items: center;
	gap: var(--spacing-1_5);
	height: var(--spacing-control);
	padding: 0 var(--spacing-2_5);
	border-radius: var(--radius-control) 0 0 var(--radius-control);
	background: var(--color-accent);
	color: var(--color-chrome);
	font-size: var(--text-sm);
	font-weight: var(--font-weight-medium);
}
.upload:hover {
	filter: brightness(1.1);
}
</style>
