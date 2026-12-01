<script lang="ts">
import PanelLeftOpen from "@lucide/svelte/icons/panel-left-open";
import { Icon, IconButton } from "@yaa/ui";
import type { Snippet } from "svelte";
import type { Attachment } from "svelte/attachments";
import type { Crumb } from "./crumb.ts";

// Spans the content column. Shows the expand-menu button when the active
// section's drawer is hidden, then breadcrumbs for the active section, and at
// the end `end` (views in Projects or section controls).
let {
	region,
	menuVisible,
	showMenuToggle,
	menuShortcut,
	ontogglemenu,
	crumbs,
	end,
}: {
	region: Attachment<HTMLElement>;
	menuVisible: boolean;
	showMenuToggle: boolean;
	menuShortcut: readonly string[] | undefined;
	ontogglemenu: () => void;
	crumbs: readonly Crumb[];
	end?: Snippet;
} = $props();
</script>

<header
	{@attach region}
	class="yaa-focus-region col-start-2 row-start-1 flex h-header items-center border-b border-border bg-surface pr-1.5 text-text-muted"
>
	<div class="flex min-w-0 flex-1 items-center">
		{#if showMenuToggle}
			<span class="flex items-center pl-1.5">
				<IconButton
					icon={PanelLeftOpen}
					label="Show left menu"
					shortcut={menuShortcut}
					size="large"
					tooltipSide="bottom"
					onclick={ontogglemenu}
				/>
			</span>
		{/if}
		<!-- When the drawer is open, match the grid gap and panel inset so
		     breadcrumbs align with the leftmost panel's content. -->
		<div
			class={[
				"flex min-w-0 items-baseline gap-2 text-md leading-none",
				menuVisible || !showMenuToggle ? "ml-panel-gap pl-3" : "pl-2",
			]}
		>
			{#each crumbs as crumb, index (index)}
				{#if index > 0}
					<span class="text-border-strong" aria-hidden="true">/</span>
				{/if}
				<span
					class={[
						"flex min-w-0 items-baseline gap-1.5",
						index === crumbs.length - 1
							? "font-medium text-text-soft"
							: "text-text-muted",
					]}
				>
					{#if crumb.icon !== undefined}
						<Icon icon={crumb.icon} class="size-3.5 self-center" />
					{/if}
					<span class={["truncate", crumb.mono && "font-mono text-sm"]}
						>{crumb.label}</span
					>
				</span>
			{:else}
				<span class="truncate">No project selected</span>
			{/each}
		</div>
	</div>
	{@render end?.()}
</header>
