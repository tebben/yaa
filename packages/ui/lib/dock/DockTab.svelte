<script lang="ts">
import {
	ChevronDown,
	ChevronRight,
	Columns2,
	Maximize2,
	Minimize2,
} from "@lucide/svelte";
import Icon from "../Icon.svelte";
import TabButton from "../TabButton.svelte";
import TabClose from "../TabClose.svelte";
import type { PanelKind } from "./dock.svelte.ts";

// A panel's tab: the whole header while the panel is alone in its group, one
// tab of a strip like the editor's file tabs when it shares it (dock.css).
// dockview colours the text by focus. A panel with a header of its own fills
// `header`, which takes the place of the icon and title while the panel is
// the shown one of its group (dock.css). Folded, it shows the panel's
// summary after that. Its actions fold or unfold it when it is stacked with
// another, add a panel beside it, show it full screen when its kind has
// that, or the grid again, and close it while the grid is shown; the fold
// button stays in sight while it is folded.
let {
	kind,
	title,
	header,
	ownHeader,
	fullScreen,
	folded,
	foldable,
	summary,
	ontogglefold,
	ontogglefullscreen,
	onsplit,
	onclose,
}: {
	kind: PanelKind | undefined;
	title: string;
	header: HTMLElement;
	ownHeader: boolean;
	fullScreen: boolean;
	folded: boolean;
	foldable: boolean;
	summary: string | undefined;
	ontogglefold: () => void;
	ontogglefullscreen: () => void;
	onsplit: () => void;
	onclose: () => void;
} = $props();
</script>

<!-- Folded with a summary, the icon and title come back in place of the
     panel's own header, and the summary takes the room after them. -->
<div
	class={[
		"flex h-full min-w-0 items-center gap-1 pr-1.5",
		ownHeader && !(folded && summary) && "yaa-own-header",
	]}
>
	<span class="yaa-tab-title min-w-0 items-center gap-2 pl-3">
		{#if kind}
			<Icon icon={kind.icon} class="size-3.5 shrink-0" />
		{/if}
		<span class="truncate font-medium">{title}</span>
	</span>
	<div
		class="yaa-tab-header h-full min-w-0 flex-1"
		{@attach (node) => node.append(header)}
	></div>
	{#if folded && summary}
		<span class="min-w-0 flex-1 truncate pl-1 text-xs text-text-muted"
			>{summary}</span
		>
	{/if}
	{#if foldable && !fullScreen}
		<span
			class={["yaa-tab-view-controls ml-auto", !folded && "yaa-tab-actions"]}
		>
			<TabButton
				label={folded ? `Unfold ${title}` : `Fold ${title}`}
				onclick={ontogglefold}
			>
				<Icon icon={folded ? ChevronRight : ChevronDown} />
			</TabButton>
		</span>
	{/if}
	<!-- A full-screen panel keeps its actions in sight, to go back. -->
	<span
		class={[
			"yaa-tab-controls gap-1",
			!(foldable && !fullScreen) && "ml-auto",
			folded
				? "yaa-folded-actions"
				: ["flex", !fullScreen && "yaa-tab-actions"],
		]}
	>
		<!-- Only the shown tab of a group has these (dock.css). -->
		<span class="yaa-tab-view-controls gap-1">
			{#if !fullScreen}
				<TabButton label={`Add a panel beside ${title}`} onclick={onsplit}>
					<Icon icon={Columns2} />
				</TabButton>
			{/if}
			{#if fullScreen || kind?.fullscreen}
				<TabButton
					label={fullScreen
						? "Show the grid again"
						: `Show ${title} full screen`}
					onclick={ontogglefullscreen}
				>
					<Icon icon={fullScreen ? Minimize2 : Maximize2} />
				</TabButton>
			{/if}
		</span>
		{#if !fullScreen}
			<TabClose label={`Close ${title}`} onclick={onclose} />
		{/if}
	</span>
</div>
