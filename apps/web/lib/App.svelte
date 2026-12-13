<script lang="ts">
import { keyParts } from "@yaa/commands/key-chord";
import { ContextMenu, TooltipProvider } from "@yaa/ui";
import { untrack } from "svelte";
import Docks from "./Docks.svelte";
import { Doctor } from "./doctor/index.ts";
import { Flash } from "./flash/index.ts";
import { LeaderMenu } from "./leader/index.ts";
import { CreatedToast, NewIssue } from "./new-issue/index.ts";
import { OverlayHost } from "./overlays/index.ts";
import { Palette } from "./palette/index.ts";
import {
	PluginFooterItem,
	PluginSection,
	setPluginManager,
	setPluginPanels,
} from "./plugins/index.ts";
import { ArchiveOrDelete, ProjectMenu } from "./projects/index.ts";
import { SceneHost } from "./scenes/index.ts";
import type { SectionItem } from "./sections/index.ts";
import { SettingsMenu, SettingsScreen } from "./settings/index.ts";
import {
	Footer,
	FooterFailure,
	Header,
	LeftMenu,
	LeftNav,
} from "./shell/index.ts";
import { Switcher } from "./switcher/index.ts";
import { ViewBar } from "./views/index.ts";
import type { Workbench } from "./workbench.svelte.ts";

let { workbench }: { workbench: Workbench } = $props();
const {
	views,
	regions,
	commands,
	palette,
	leader,
	overlays,
	projects,
	worktrees,
	requests,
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
	onpointerdowncapture={workbench.handlePointerDown}
	onpointerupcapture={workbench.handleMouseButton}
	onauxclickcapture={workbench.handleMouseButton}
	onblur={commands.cancelChord}
/>

<TooltipProvider>
	<ContextMenu
		label="Actions"
		items={workbench.contextMenus.items}
		onclose={workbench.contextMenus.close}
		class="contents"
	>
		<!-- Isolated, so no z-index in a panel, such as the editor's scroll
		     marks, rises above the scenes, overlays and menus after it. -->
		<div
			class="isolate grid h-screen grid-cols-[auto_minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)_auto]"
			data-focus-highlight={regions.highlighted || undefined}
		>
			<LeftNav
				railRegion={regions.region("rail", "vertical")}
				top={sections.top}
				bottom={sections.bottom}
				activeId={sections.activeId}
				menuVisible={workbench.menuVisible}
				menuWidth={workbench.menuWidth}
				canCollapse={sections.active.hasMenu}
				menuTitle={settings.menuTitle}
				menuShortcut={shortcut("menu.toggle")}
				{sectionShortcut}
				sectionBadge={workbench.sectionBadge}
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
								ssh={workbench.sshProjects}
								menu={workbench.projectMenu}
								badgeOf={requests.badgeOf}
								folderIcons={settings.projectIcons}
								shortcuts={{
									add: shortcut("project.add"),
									addSsh: shortcut("project.addSsh"),
									search: shortcut("menu.search"),
								}}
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
				switcher={workbench.headerSwitcher}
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
						<div
							class="flex items-center gap-1"
							bind:this={headerEndHost}
						></div>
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
					<SettingsScreen {settings} {shortcut} />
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
				<Docks
					{workbench}
					addKeys={shortcut("panel.add")}
					onadd={() => commands.run("panel.add")}
				/>
			</main>
			<Footer
				status={projects.status}
				state={projects.worktree && projects.stateOf(projects.worktree.id)}
				waiting={projects.waiting()}
				notice={workbench.notice}
				onholdnotice={workbench.holdNotice}
				onaction={commands.run}
				onpeek={(kind) =>
					projects.worktree && views.peek(projects.worktree.id, kind)}
				region={regions.region("footer", "horizontal")}
				floor={workbench.floor.attach}
			>
				{#snippet failure()}
					{@const { failures } = workbench}
					{@const shown = failures.shown}
					{#if shown}
						<FooterFailure
							failure={shown.failure}
							others={shown.others}
							onhold={failures.holdShown}
							ondismiss={failures.dismiss}
							onlist={() => commands.run("failures.show")}
						/>
					{/if}
				{/snippet}
				{#snippet items(side)}
					{@const worktree = projects.worktree?.id}
					{#if worktree !== undefined}
						{#each plugins.footerItems[side] as id (`${worktree} ${id}`)}
							<PluginFooterItem
								{id}
								{worktree}
								mount={plugins.mountFooterItem}
							/>
						{/each}
					{/if}
				{/snippet}
			</Footer>
		</div>
		<div class="hidden" aria-hidden="true" bind:this={sectionPark}></div>
		<SceneHost scenes={workbench.scenes} props={workbench.sceneProps} />
		<Palette {palette} rewriteKeys={shortcut("palette.rewrite") ?? []} />
		<OverlayHost {overlays} />
		<Switcher switcher={workbench.switcher} />
		<ArchiveOrDelete end={worktrees.end} />
		<Doctor doctor={workbench.doctor} />
		<NewIssue
			form={workbench.newIssue}
			projects={projects.projects}
			agents={settings.agents}
			keys={(id) => shortcut(id) ?? []}
			{...workbench.newIssueLinks}
		/>
		<CreatedToast
			form={workbench.newIssue}
			copy={workbench.newIssueLinks.copy}
		/>
		<Flash flash={workbench.flash} />
		<LeaderMenu
			menu={leader}
			keysFor={commands.keysFor}
			place={`${projects.selected?.id} ${projects.worktree?.id} ${sections.activeId}`}
			covered={palette.open ||
				overlays.open !== undefined ||
				workbench.switcher.open ||
				workbench.newIssue.project !== undefined ||
				worktrees.end.choices !== undefined}
		/>
	</ContextMenu>
</TooltipProvider>
