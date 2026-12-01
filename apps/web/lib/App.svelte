<script lang="ts">
import { keyParts } from "@yaa/commands/key-chord";
import { TooltipProvider } from "@yaa/ui";
import { untrack } from "svelte";
import DockStack from "./DockStack.svelte";
import { LeaderMenu } from "./leader/index.ts";
import { OverlayHost } from "./overlays/index.ts";
import { OverviewDock } from "./overview/index.ts";
import { Palette } from "./palette/index.ts";
import {
	PluginFooterItem,
	PluginSection,
	setPluginManager,
	setPluginPanels,
} from "./plugins/index.ts";
import { ProjectMenu } from "./projects/index.ts";
import type { SectionItem } from "./sections/index.ts";
import { SettingsMenu, SettingsScreen } from "./settings/index.ts";
import { Footer, Header, LeftMenu, LeftNav } from "./shell/index.ts";
import { ViewBar } from "./views/index.ts";
import WorktreeDock from "./WorktreeDock.svelte";
import type { Workbench } from "./workbench.svelte.ts";

let { workbench }: { workbench: Workbench } = $props();
const {
	views,
	overview,
	regions,
	commands,
	palette,
	leader,
	overlays,
	projects,
	worktrees,
	settings,
	sections,
	plugins,
} = $derived(workbench);
setPluginManager(untrack(() => workbench.plugins));
setPluginPanels({
	mount: (kind, worktree, frame) =>
		workbench.plugins.panels.mount(kind, worktree, frame),
	mountProject: (kind, project, frame) =>
		workbench.plugins.panels.mountProject(kind, project, frame),
});

let menuHost = $state<HTMLElement>();
let headerEndHost = $state<HTMLElement>();
let sectionPark = $state<HTMLElement>();

// A dock on screen makes the window interactive: the launch time the smoke
// test measures (docs/spec/12-stack-packaging.md).
$effect(() => {
	if (workbench.dock) performance.mark("yaa:interactive");
});

const shortcut = (id: string) =>
	commands.keysFor(id).slice(0, 1).map(keyParts)[0];
const sectionShortcut = (section: SectionItem) =>
	section.id === "settings"
		? shortcut("settings.open")
		: (shortcut(`section.show.${section.id}`) ??
			shortcut(`section.show.${sections.all.indexOf(section) + 1}`));
</script>

<!-- A click hides the focus edge until a key moves focus again. -->
<svelte:window
	onkeydowncapture={commands.handleKey}
	onpointerdowncapture={regions.hideHighlight}
/>

<TooltipProvider>
	<div
		class="grid h-screen grid-cols-[auto_minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)_auto]"
		data-focus-highlight={regions.highlighted || undefined}
	>
		<LeftNav
			railRegion={regions.region("rail", "vertical")}
			top={sections.top}
			bottom={sections.bottom}
			activeId={sections.activeId}
			menuVisible={workbench.menuVisible}
			canCollapse={sections.active.hasMenu}
			menuShortcut={shortcut("menu.toggle")}
			{sectionShortcut}
			ontogglemenu={() => commands.run("menu.toggle")}
			onselect={workbench.clickSection}
		>
			{#snippet drawer()}
				<LeftMenu
					region={regions.region("menu", "vertical")}
					label={sections.active.title}
				>
					{#if sections.activeId === "settings"}
						<SettingsMenu {settings} />
					{:else if sections.activeId === "projects"}
						<ProjectMenu
							{projects}
							{worktrees}
							addShortcut={shortcut("project.add")}
						/>
					{:else}
						<div
							class="flex min-h-0 flex-1 flex-col"
							bind:this={menuHost}
						></div>
					{/if}
				</LeftMenu>
			{/snippet}
		</LeftNav>
		<Header
			region={regions.region("header", "horizontal")}
			menuVisible={workbench.menuVisible}
			showMenuToggle={!workbench.menuVisible && sections.active.hasMenu}
			menuShortcut={shortcut("menu.toggle")}
			ontogglemenu={() => commands.run("menu.toggle")}
			crumbs={workbench.crumbs}
		>
			{#snippet end()}
				{@const worktree = workbench.onScreen}
				{#if worktree !== undefined}
					<ViewBar
						{worktree}
						views={views.of(worktree)}
						current={views.current(worktree)}
						names={settings.viewNames}
						shortcut={(position) => shortcut(`view.show.${position + 1}`)}
						newShortcut={shortcut("view.new")}
						actions={workbench.viewActions}
					/>
				{:else if sections.active.kind === "plugin"}
					<div class="flex items-center gap-1" bind:this={headerEndHost}></div>
				{/if}
			{/snippet}
		</Header>
		<main
			{@attach regions.main}
			class={[
				"col-start-2 row-start-2 min-h-0 bg-grid p-panel-gap outline-none",
				workbench.dock === undefined && "yaa-focus-region",
			]}
		>
			{#if sections.activeId === "settings"}
				<SettingsScreen {settings} />
			{:else if sections.active.kind === "plugin"}
				{#key sections.activeId}
					<PluginSection
						sectionId={sections.activeId}
						mount={plugins.mountSection}
						slots={{
							menu: () => menuHost ?? sectionPark,
							headerEnd: () => headerEndHost ?? sectionPark,
						}}
					/>
				{/key}
			{:else if projects.view === undefined}
				<p class="p-3 text-text-muted">
					Add a project, or pick one in the left menu.
				</p>
			{/if}
			<DockStack docks={views.docks} onScreen={workbench.onScreen}>
				{#snippet children(worktree, dock, visible)}
					<WorktreeDock
						{worktree}
						{dock}
						{visible}
						{views}
						addKeys={shortcut("panel.add")}
						onadd={() => commands.run("panel.add")}
					/>
				{/snippet}
			</DockStack>
			<DockStack docks={overview.docks} onScreen={workbench.overviewOnScreen}>
				{#snippet children(project, dock, visible)}
					<OverviewDock
						{project}
						{dock}
						{visible}
						{overview}
						addKeys={shortcut("panel.add")}
						onadd={() => commands.run("panel.add")}
					/>
				{/snippet}
			</DockStack>
		</main>
		<Footer
			status={projects.status}
			state={projects.worktree && projects.stateOf(projects.worktree.id)}
			message={workbench.failure}
			notice={workbench.notice}
			onaction={commands.run}
			region={regions.region("footer", "horizontal")}
		>
			{#snippet items()}
				{@const worktree = projects.worktree?.id}
				{#if worktree !== undefined}
					{#each plugins.footerItems as id (`${worktree} ${id}`)}
						<PluginFooterItem {id} {worktree} mount={plugins.mountFooterItem} />
					{/each}
				{/if}
			{/snippet}
		</Footer>
	</div>
	<div class="hidden" aria-hidden="true" bind:this={sectionPark}></div>
	<Palette {palette} rewriteKeys={shortcut("palette.rewrite") ?? []} />
	<OverlayHost {overlays} />
	<LeaderMenu
		menu={leader}
		keysFor={commands.keysFor}
		place={`${projects.selected?.id} ${projects.worktree?.id} ${sections.activeId}`}
		covered={palette.open || overlays.open !== undefined}
	/>
</TooltipProvider>
