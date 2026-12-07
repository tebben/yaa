<script lang="ts">
import { RailButton } from "@yaa/ui";
import type { Attachment } from "svelte/attachments";
import type { SectionItem } from "../sections/index.ts";

// Persistent narrow navigation rail on the left edge, staying visible even
// when the section's menu drawer is collapsed.
let {
	region,
	top,
	bottom,
	activeId,
	drawerOpen,
	shortcut,
	badgeOf,
	onselect,
}: {
	region: Attachment<HTMLElement>;
	top: readonly SectionItem[];
	bottom: readonly SectionItem[];
	activeId: string;
	drawerOpen: boolean;
	shortcut: (section: SectionItem) => readonly string[] | undefined;
	// A count on the section's button, with the label that says what it counts.
	badgeOf: (
		section: SectionItem,
	) => { count: number; fill: string; label: string } | undefined;
	onselect: (id: string) => void;
} = $props();
</script>

<nav
	{@attach region}
	class={[
		"yaa-focus-region flex min-h-0 w-rail shrink-0 flex-col items-center gap-1 bg-menu py-1 pb-2",
		drawerOpen && "border-r border-border/75",
	]}
	aria-label="Sections"
>
	{#each top as section (section.id)}
		{@const badge = badgeOf(section)}
		<RailButton
			icon={section.icon}
			label={badge?.label ?? section.title}
			shortcut={shortcut(section)}
			current={section.id === activeId}
			{badge}
			onclick={() => onselect(section.id)}
		/>
	{/each}
	<div class="flex-1"></div>
	{#each bottom as section (section.id)}
		<RailButton
			icon={section.icon}
			label={section.title}
			shortcut={shortcut(section)}
			current={section.id === activeId}
			onclick={() => onselect(section.id)}
		/>
	{/each}
</nav>
