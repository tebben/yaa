<script lang="ts">
import PanelLeftClose from "@lucide/svelte/icons/panel-left-close";
import { BrandMark, IconButton } from "@yaa/ui";
import type { Snippet } from "svelte";
import type { Attachment } from "svelte/attachments";
import type { SectionItem } from "../sections/index.ts";
import SectionRail from "./SectionRail.svelte";

// Full-height left navigation column: the brand row (wordmark + collapse when
// open, merge mark alone when collapsed) over the persistent section rail and
// optional section drawer.
let {
	railRegion,
	top,
	bottom,
	activeId,
	menuVisible,
	canCollapse,
	menuShortcut,
	sectionShortcut,
	ontogglemenu,
	onselect,
	drawer,
}: {
	railRegion: Attachment<HTMLElement>;
	top: readonly SectionItem[];
	bottom: readonly SectionItem[];
	activeId: string;
	menuVisible: boolean;
	canCollapse: boolean;
	menuShortcut: readonly string[] | undefined;
	sectionShortcut: (section: SectionItem) => readonly string[] | undefined;
	ontogglemenu: () => void;
	onselect: (id: string) => void;
	drawer?: Snippet;
} = $props();
</script>

<div
	class="col-start-1 row-span-2 row-start-1 flex min-h-0 flex-col border-r border-border bg-menu"
>
	<div class="flex h-header shrink-0 items-center">
		{#if menuVisible}
			<span
				class="pl-3 pb-0.5 text-wordmark leading-none font-semibold tracking-[-0.035em] text-text select-none"
				>yaa</span
			>
			{#if canCollapse}
				<span class="mr-1.5 ml-auto flex items-center">
					<IconButton
						icon={PanelLeftClose}
						label="Hide left menu"
						shortcut={menuShortcut}
						size="large"
						tooltipSide="bottom"
						onclick={ontogglemenu}
					/>
				</span>
			{/if}
		{:else}
			<div class="flex h-header w-rail items-center justify-center">
				<BrandMark class="size-4.5 text-text" />
			</div>
		{/if}
	</div>
	<div class="flex min-h-0 flex-1">
		<SectionRail
			region={railRegion}
			{top}
			{bottom}
			{activeId}
			drawerOpen={menuVisible}
			shortcut={sectionShortcut}
			{onselect}
		/>
		{#if menuVisible}
			{@render drawer?.()}
		{/if}
	</div>
</div>
