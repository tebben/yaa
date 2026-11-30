<script lang="ts">
import Settings from "@lucide/svelte/icons/settings";
import { keyParts } from "@yaa/commands/key-chord";
import { IconButton, TooltipProvider } from "@yaa/ui";
import { LeaderMenu } from "./leader/index.ts";
import { OverlayHost } from "./overlays/index.ts";
import { Palette } from "./palette/index.ts";
import { setPluginPanels } from "./plugins/index.ts";
import { ProjectMenu, ProjectOverview } from "./projects/index.ts";
import { SettingsMenu, SettingsScreen } from "./settings/index.ts";
import { Footer, Header, LeftMenu } from "./shell/index.ts";
import { ViewBar } from "./views/index.ts";
import WorktreeDock from "./WorktreeDock.svelte";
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
	settings,
} = $derived(workbench);
setPluginPanels({
	mount: (kind, worktree, frame) =>
		workbench.plugins.panels.mount(kind, worktree, frame),
});

// The window is interactive once a dock is on screen: the launch time the
// smoke test measures (docs/spec/12-stack-packaging.md).
$effect(() => {
	if (workbench.dock) performance.mark("yaa:interactive");
});

const shortcut = (id: string) => {
	const [key] = commands.keysFor(id);
	return key === undefined ? undefined : keyParts(key);
};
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
		{#if workbench.menuOpen}
			<LeftMenu
				region={regions.region("menu", "vertical")}
				label={settings.open ? "Settings" : "Projects"}
			>
				{#if settings.open}
					<SettingsMenu
						{settings}
						onclose={() => commands.run("settings.close")}
					/>
				{:else}
					<ProjectMenu
						{projects}
						{worktrees}
						addShortcut={shortcut("project.add")}
					/>
					<div class="mt-2 flex border-t border-border px-1.5 pt-2">
						<IconButton
							icon={Settings}
							label="Settings"
							shortcut={shortcut("settings.open")}
							onclick={() => commands.run("settings.open")}
						/>
					</div>
				{/if}
			</LeftMenu>
		{/if}
		<Header
			region={regions.region("header", "horizontal")}
			menuOpen={workbench.menuOpen}
			menuShortcut={shortcut("menu.toggle")}
			ontogglemenu={() => commands.run("menu.toggle")}
			crumbs={settings.open ? settings.crumbs : projects.crumbs}
		>
			{#snippet end()}
				{@const worktree = projects.worktree?.id}
				{#if worktree !== undefined && !settings.open}
					<ViewBar
						views={views.of(worktree)}
						current={views.current(worktree)?.id}
						shortcut={(position) => shortcut(`view.show.${position + 1}`)}
						onshow={(id) => views.show(worktree, id)}
					/>
				{/if}
			{/snippet}
		</Header>
		<main class="col-start-2 row-start-2 min-h-0 bg-grid p-panel-gap">
			{#if settings.open}
				<SettingsScreen {settings} />
			{:else if projects.selected && projects.view === "overview"}
				{@const project = projects.selected}
				<ProjectOverview
					{project}
					onopenbranch={(worktree) =>
						projects.go({ project: project.id, worktree })}
				/>
			{:else if projects.view === undefined}
				<p class="p-3 text-text-muted">
					Add a project, or pick one in the left menu.
				</p>
			{/if}
			<!-- Every opened worktree keeps its dock while hidden, so its panels
			     keep their state. -->
			{#each views.docks as [id, dock] (id)}
				{@const visible = !settings.open && projects.worktree?.id === id}
				<div class={["size-full", !visible && "hidden"]}>
					<WorktreeDock
						worktree={id}
						{dock}
						{visible}
						{views}
						addKeys={shortcut("panel.add")}
						onadd={() => commands.run("panel.add")}
					/>
				</div>
			{/each}
		</main>
		<Footer
			status={projects.status}
			state={projects.worktree && projects.stateOf(projects.worktree.id)}
			message={workbench.failure}
			update={workbench.updates.notice}
			onaction={commands.run}
			region={regions.region("footer", "horizontal")}
		/>
	</div>
	<Palette {palette} rewriteKeys={shortcut("palette.rewrite") ?? []} />
	<OverlayHost {overlays} />
	<LeaderMenu
		menu={leader}
		keysFor={commands.keysFor}
		place={`${projects.worktree?.id} ${settings.open}`}
		covered={palette.open || overlays.open !== undefined}
	/>
</TooltipProvider>
