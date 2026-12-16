import { pluginFileUrl } from "@yaa/contracts/app-urls";
import { errorMessage } from "@yaa/contracts/errors";
import type { IssueSummary } from "@yaa/contracts/issue-tracker";
import type {
	PanelScope,
	PluginConnector,
	PluginManifest,
} from "@yaa/contracts/plugin-manifest";
import type { PluginsState } from "@yaa/contracts/plugins";
import type { Project, Worktree } from "@yaa/contracts/projects";
import type { Disposable } from "@yaa/contracts/protocol";
import type {
	OpenDocument,
	PanelSettings,
	PickSource,
	PluginViewContext,
	ProjectSnapshot,
	SceneProp,
	SceneSurfaces,
	SectionProjects,
} from "@yaa/plugin-api/ui";
import type { DockController, PanelKind } from "@yaa/ui/dock";
import type { ListViews } from "../commands/index.ts";
import type { CoreConnection } from "../core-connection.ts";
import type { MountedOverlay } from "../overlays/index.ts";
import type { MountedScene } from "../scenes/index.ts";
import type { SectionItem } from "../sections/index.ts";
import type { Crumb } from "../shell/crumb.ts";
import type { TerminalLinks } from "../terminals/index.ts";
import { createFooterItemContext } from "./footer-item-context.ts";
import { createOverlayContext } from "./overlay-context.ts";
import PluginPanel from "./PluginPanel.svelte";
import ProjectPluginPanel from "./ProjectPluginPanel.svelte";
import { createPanelContext } from "./panel-context.ts";
import { createPanelHandlers } from "./panel-handlers.ts";
import { createContributions } from "./plugin-contributions.ts";
import type { PluginPanels } from "./plugin-panels.ts";
import { createPluginRegistry } from "./plugin-registry.svelte.ts";
import type { MountedSection, SectionSlots } from "./plugin-sections.ts";
import { appSvelteVersion } from "./plugin-ui.ts";
import {
	createProjectPanelContext,
	overviewScope,
} from "./project-panel-context.ts";
import { createSceneContext, sceneScope } from "./scene-context.ts";
import { createSectionContext, SECTION_SCOPE } from "./section-context.ts";
import { createSectionLinks } from "./section-links.ts";
import { createSelectedAnnotations } from "./selected-annotations.ts";
import { createShownFiles } from "./shown-files.ts";
import type { NewIssueHost } from "./view-context.ts";
import type { WorkflowStarter, WorkflowsHost } from "./view-workflows.ts";
import { createViewWorktrees } from "./view-worktree.ts";
import { createWorkflowViews } from "./workflow-views.svelte.ts";

type PluginsOptions = {
	core: CoreConnection;
	terminals: TerminalLinks;
	// The settings, for panels: `loaded` settles once they are read.
	settings: PanelSettings & { loaded: Promise<unknown> };
	// Shows a failure the user should see, such as a command that failed,
	// keyed by what failed when a later success clears it.
	report(message: string, key?: string): void;
	clear(key: string): void;
	// A listed worktree, by id.
	worktree(id: string): Worktree | undefined;
	// The worktree whose grid is open, if one is.
	openWorktree(): string | undefined;
	// A worktree's dock, once it is there.
	dock(worktree: string): DockController | undefined;
	// Brings a panel of the worktree into view, in whichever view has it.
	reveal(worktree: string, kind: string, takeOver: boolean): void;
	// The same, and focuses it.
	goToPanel(worktree: string, kind: string): void;
	// Shows a panel of the worktree full screen for a look.
	peekPanel(worktree: string, kind: string): void;
	// A listed project, by id.
	project(id: string): Project | undefined;
	// The project a listed worktree belongs to.
	projectOf(worktree: string): Project | undefined;
	// Shows a page of the settings screen, at the row `target` names.
	openSettings(page: string, target?: string): void;
	// Asks whether to archive the worktree or delete it.
	archiveOrDeleteWorktree(project: string, worktree: string): void;
	// Opens the worktree of a change request's branch, whose head is a ref of
	// the project's origin.
	openWorktreeForRef(
		project: string,
		branch: string,
		ref: string,
		command?: string,
	): void;
	// Opens the naming step for a worktree started from an issue.
	createWorktreeFromIssue(project: string, issue: IssueSummary): void;
	// Shows the project's page in the settings screen, at the row `target`
	// names.
	openProjectSettings(project: string, target?: string): void;
	// The issue trackers a project can choose, and choosing one.
	issueTrackers(project: string): Promise<readonly PluginConnector[]>;
	chooseIssueTracker(project: string, connector: string): void;
	newIssue: NewIssueHost;
	// The app's Run workflow picker.
	workflows: WorkflowStarter;
	// The project whose overview is on screen, if one is.
	openOverview(): string | undefined;
	// A project's overview dock, once it is there.
	overviewDock(project: string): DockController | undefined;
	watchProject(
		project: string,
		listener: (snapshot: ProjectSnapshot) => void,
	): Disposable;
	openProjectWorktree(
		project: string,
		worktree: string,
		command?: string,
	): void;
	// Opens the worktree and waits for its dock to mount so a document can open.
	prepareWorktree(project: string, worktree: string): Promise<void>;
	overlays: {
		// The overlay that is open, if one is.
		openId(): string | undefined;
		// The worktree whose grid is on screen, where an overlay can open.
		onScreen(): string | undefined;
		show(overlay: string): void;
	};
	// Opens the palette on a plugin's list.
	pick(source: PickSource): void;
	keysFor(command: string): readonly string[];
	contextMenu: PluginViewContext["contextMenu"];
	runCommand(command: string): void;
	// Opens a yaa link for a view.
	openLink(link: string): void;
	// Where views register their lists for the app's list keys.
	lists: ListViews;
	sections: {
		activeId(): string;
		show(id: string): void;
		setCrumbs(id: string, crumbs: readonly Crumb[]): void;
	};
	scenes: { isOpen(id: string): boolean; show(id: string): void };
	// What scenes stand on, as it is and after each change.
	watchSurfaces(listener: (surfaces: SceneSurfaces) => void): Disposable;
	// The icons and labels one scene may move, put back when it closes.
	propsForScene(): { find(): readonly SceneProp[]; dispose(): void };
	projects: SectionProjects;
};

// The plugins core loaded, as the renderer uses them: their panel kinds,
// overlays, sections and footer items with the context each view gets, and
// their commands and keys. The registry keeps the plugins themselves, their
// UI modules and dev-mode hot reload (docs/spec/03-plugins.md).
export const createPlugins = ({
	core,
	terminals,
	settings,
	report,
	clear,
	worktree,
	openWorktree,
	dock,
	reveal,
	goToPanel,
	peekPanel,
	project,
	projectOf,
	openSettings,
	archiveOrDeleteWorktree,
	openWorktreeForRef,
	createWorktreeFromIssue,
	openProjectSettings,
	issueTrackers,
	chooseIssueTracker,
	newIssue,
	workflows: starter,
	openOverview,
	overviewDock,
	watchProject,
	openProjectWorktree,
	prepareWorktree,
	overlays,
	pick,
	keysFor,
	contextMenu,
	runCommand,
	openLink,
	lists,
	sections,
	scenes,
	watchSurfaces,
	propsForScene,
	projects,
}: PluginsOptions) => {
	const registry = createPluginRegistry({ core, settings, report });
	const { views, providers, connectors } = registry;
	const sectionLinks = createSectionLinks();
	const workflows: WorkflowsHost = {
		start: starter.start,
		view: createWorkflowViews({ registry, client: core.client }),
	};
	const worktrees = createViewWorktrees(core);
	const viewCommands = createPanelHandlers<void>();
	const panelFiles = createPanelHandlers<OpenDocument>();
	const shownTerminals = createPanelHandlers<string>();
	const shownFiles = createShownFiles();
	const selectedAnnotations = createSelectedAnnotations();

	const openDocument = (worktree: string, file: OpenDocument) => {
		const { opener } = registry;
		if (opener === undefined || dock(worktree) === undefined) {
			const name =
				file.target.kind === "report"
					? "the review report"
					: file.target.kind === "artifact"
						? file.target.title
						: file.target.path;
			report(`Nothing can open ${name}`);
			return;
		}
		reveal(worktree, opener, file.focus ?? true);
		panelFiles.deliver(worktree, opener, file);
	};

	const showTerminal = (worktree: string, terminal: string) => {
		const { terminalPanel } = registry;
		if (terminalPanel === undefined || dock(worktree) === undefined) {
			report("No panel shows terminals");
			return;
		}
		reveal(worktree, terminalPanel, true);
		shownTerminals.deliver(worktree, terminalPanel, terminal);
	};

	const listed = (id: string) => {
		const found = worktree(id);
		if (found === undefined) throw new Error(`No worktree ${id}`);
		return found;
	};

	const listedProject = (id: string) => {
		const found = project(id);
		if (found === undefined) throw new Error(`No project ${id}`);
		return found;
	};

	const listedProjectOf = (worktree: string) => {
		const found = projectOf(worktree);
		if (found === undefined) {
			throw new Error(`No project holds the worktree ${worktree}`);
		}
		return {
			id: found.id,
			name: found.name,
			defaultBranch: found.defaultBranch,
		};
	};

	// The ids of the commands that run in the view, section or scene.
	const declared = (
		{ contributes }: PluginManifest,
		view: "panel" | "overlay" | "section" | "scene",
		id: string,
	) =>
		new Set(
			contributes.commands.flatMap((command) =>
				command[view] === id ? [command.id] : [],
			),
		);

	// What a panel's and an overlay's context share.
	const viewOptions = (plugin: PluginManifest, worktree: string) => {
		const found = listed(worktree);
		const owner = listedProjectOf(worktree);
		return {
			core,
			settings,
			connectors,
			commands: viewCommands,
			keysFor,
			contextMenu,
			runCommand,
			openLink,
			lists,
			worktrees: worktrees.view,
			openDocument: (file: OpenDocument) => openDocument(found.id, file),
			openSettings,
			plugin: plugin.id,
			worktree: found,
			project: owner,
			archiveOrDeleteWorktree: () =>
				archiveOrDeleteWorktree(owner.id, found.id),
			newIssue,
			workflows,
		};
	};

	const panels: PluginPanels = {
		mount(kind, id, frame) {
			return views.mount({
				plugin: registry.owner("panel", kind),
				title: ({ contributes }) =>
					contributes.panels.find(
						(panel) => panel.id === kind && panel.scopes.includes("worktree"),
					)?.title,
				prepare(manifest, module) {
					const component = module.panel(kind);
					return () => ({
						component,
						...createPanelContext({
							...viewOptions(manifest, id),
							terminals,
							files: panelFiles,
							shownTerminals,
							showTerminal: (terminal) => showTerminal(id, terminal),
							pick: (source) => {
								// An overlay owns the keyboard, so the palette waits for
								// none.
								if (openWorktree() === id && overlays.openId() === undefined) {
									pick(source);
								} else source.closed?.();
							},
							frame,
							providers,
							shownFiles,
							selectedAnnotations,
							showPanel: (panel) => goToPanel(id, panel),
							kind,
							declared: declared(manifest, "panel", kind),
						}),
					});
				},
			});
		},
		mountProject(kind, projectId, frame) {
			return views.mount({
				plugin: registry.owner("panel", kind),
				title: ({ contributes }) =>
					contributes.panels.find(
						(panel) => panel.id === kind && panel.scopes.includes("project"),
					)?.title,
				prepare(manifest, module) {
					const component = module.projectPanel(kind);
					const commandIds = declared(manifest, "panel", kind);
					return () => {
						const found = listedProject(projectId);
						const main = found.worktrees[0];
						if (main === undefined) {
							throw new Error(`Project ${projectId} has no main checkout`);
						}
						const next = createProjectPanelContext({
							core,
							workflows,
							settings,
							connectors,
							providers,
							commands: viewCommands,
							keysFor,
							contextMenu,
							runCommand,
							openLink,
							lists,
							worktrees: worktrees.view,
							openDocument: (file) =>
								void prepareWorktree(projectId, main.id)
									.then(() => openDocument(main.id, file))
									.catch((error: unknown) => report(errorMessage(error))),
							openSettings,
							plugin: manifest.id,
							declared: commandIds,
							project: found,
							watchProject,
							openWorktree: (worktreeId, command) =>
								openProjectWorktree(projectId, worktreeId, command),
							openWorktreeForRef: (branch, ref, command) =>
								openWorktreeForRef(projectId, branch, ref, command),
							createWorktreeFromIssue: (issue) =>
								createWorktreeFromIssue(projectId, issue),
							openProjectSettings: (target) =>
								openProjectSettings(projectId, target),
							issueTrackers: () => issueTrackers(projectId),
							chooseIssueTracker: (connector) =>
								chooseIssueTracker(projectId, connector),
							newIssue,
							pick: (source) => {
								if (
									openOverview() === projectId &&
									overlays.openId() === undefined
								) {
									pick(source);
								} else source.closed?.();
							},
							frame,
							kind,
						});
						return {
							component,
							context: next.context,
							dispose() {
								viewCommands.drop(overviewScope(projectId), commandIds);
								next.dispose();
							},
						};
					};
				},
			});
		},
	};

	const mountOverlay = (
		overlay: string,
		id: string,
		close: () => void,
	): MountedOverlay =>
		views.mount({
			plugin: registry.owner("overlay", overlay),
			title: ({ contributes }) =>
				contributes.overlays.find((listed) => listed.id === overlay)?.title,
			prepare(manifest, module) {
				const component = module.overlay(overlay);
				return () => {
					const commandIds = declared(manifest, "overlay", overlay);
					const next = createOverlayContext({
						...viewOptions(manifest, id),
						view: overlay,
						declared: commandIds,
						close,
					});
					return {
						component,
						context: next.context,
						dispose() {
							viewCommands.drop(id, commandIds);
							next.dispose();
						},
					};
				};
			},
			removed: close,
		});

	const mountScene = (scene: string, close: () => void): MountedScene =>
		views.mount({
			plugin: registry.owner("scene", scene),
			title: ({ contributes }) =>
				contributes.scenes.find((listed) => listed.id === scene)?.title,
			prepare(manifest, module) {
				const component = module.scene(scene);
				return () => {
					const commandIds = declared(manifest, "scene", scene);
					const next = createSceneContext({
						core,
						settings,
						commands: viewCommands,
						keysFor,
						runCommand,
						watchSurfaces,
						propsForScene,
						plugin: manifest.id,
						scene,
						declared: commandIds,
						close,
					});
					return {
						component,
						context: next.context,
						dispose() {
							viewCommands.drop(sceneScope(scene), commandIds);
							next.dispose();
						},
					};
				};
			},
			removed: close,
		});

	const mountFooterItem = (item: string, id: string) =>
		views.mount({
			plugin: registry.owner("footerItem", item),
			title: ({ contributes }) =>
				contributes.footerItems.find((listed) => listed.id === item)?.title,
			prepare(_manifest, module) {
				const component = module.footerItem(item);
				return () => ({
					component,
					...createFooterItemContext({
						core,
						connectors,
						worktree: listed(id),
						project: listedProjectOf(id),
						providers,
						peekPanel: (kind) => peekPanel(id, kind),
					}),
				});
			},
		});

	const kindsOf = (
		list: readonly PluginManifest[],
		scope: PanelScope = "worktree",
	): Map<string, PanelKind> =>
		new Map(
			list.flatMap(({ id, contributes }) => {
				const revision = registry.revision(id);
				return contributes.panels
					.filter(({ scopes }) => scopes.includes(scope))
					.map(
						(panel) =>
							[
								panel.id,
								{
									title: panel.title,
									category: panel.category,
									icon: pluginFileUrl(id, panel.icon, revision),
									component:
										scope === "project" ? ProjectPluginPanel : PluginPanel,
									fullscreen: panel.fullscreen,
								},
							] as const,
					);
			}),
		);

	const panelEntries = (list: readonly PluginManifest[]) =>
		new Map(
			list.flatMap(({ id, contributes }) => {
				const revision = registry.revision(id);
				return contributes.panels.map(
					(panel) =>
						[
							panel.id,
							{
								title: panel.title,
								icon: pluginFileUrl(id, panel.icon, revision),
								scopes: panel.scopes,
							},
						] as const,
				);
			}),
		);

	const sectionsOf = (list: readonly PluginManifest[]): SectionItem[] =>
		list.flatMap(({ id, contributes }) => {
			const revision = registry.revision(id);
			return contributes.sections.map((section) => ({
				id: section.id,
				title: section.title,
				icon: pluginFileUrl(id, section.icon, revision),
				placement: section.placement ?? "top",
				hasMenu: section.menu ?? true,
				kind: "plugin" as const,
			}));
		});

	const mountSection = (
		sectionId: string,
		slots: SectionSlots,
	): MountedSection => {
		const contributed = ({ contributes }: PluginManifest) =>
			contributes.sections.find((listed) => listed.id === sectionId);
		return views.mount({
			plugin: registry.owner("section", sectionId),
			title: (manifest) => contributed(manifest)?.title,
			prepare(manifest, module) {
				const component = module.section(sectionId);
				const section = contributed(manifest);
				if (section === undefined) {
					throw new Error(`No plugin contributes the section ${sectionId}`);
				}
				return () => {
					const commandIds = declared(manifest, "section", sectionId);
					const revision = registry.revision(manifest.id);
					const next = createSectionContext({
						core,
						workflows,
						providers,
						settings,
						connectors,
						commands: viewCommands,
						keysFor,
						contextMenu,
						runCommand,
						openLink,
						openSettings,
						lists,
						pick: (source) => {
							if (
								sections.activeId() === sectionId &&
								overlays.openId() === undefined
							) {
								pick(source);
							} else source.closed?.();
						},
						projects,
						plugin: manifest.id,
						revision,
						sectionId,
						sectionTitle: section.title,
						sectionIcon: pluginFileUrl(manifest.id, section.icon, revision),
						declared: commandIds,
						slots,
						onCrumbs: (crumbs) => sections.setCrumbs(sectionId, crumbs),
						links: sectionLinks,
					});
					return {
						component,
						context: next.context,
						dispose() {
							viewCommands.drop(SECTION_SCOPE, commandIds);
							next.dispose();
						},
					};
				};
			},
		});
	};

	return {
		manifests: registry.manifests,
		// The checkouts whose views are on screen, which hear of file changes;
		// the others hear once they show again.
		showCheckouts: worktrees.show,
		// Every connector the loaded plugins contribute, with icon URLs.
		connectors,
		onManifestsChanged: registry.onManifestsChanged,
		get state(): PluginsState {
			return registry.state;
		},
		get appSvelteVersion() {
			return appSvelteVersion;
		},
		uiError: registry.uiError,
		revisionOf: (id: string): number => registry.revision(id) ?? 0,
		panels,
		mountOverlay,
		mountSection,
		// A yaa link to a plugin's section: shows it, which gets the path.
		openSectionLink(section: string, path: string) {
			sectionLinks.send(section, path);
			sections.show(section);
		},
		// The page a mounted plugin section says it shows.
		sectionPage: sectionLinks.shown,
		mountScene,
		showTerminal,
		get footerItems() {
			return registry.footerItems;
		},
		mountFooterItem,
		sectionList: (sectionId: string) => lists.of(SECTION_SCOPE, sectionId),
		kindsOf,
		panelEntries,
		sectionsOf,
		// The panel kinds plugins contribute, in plugin and manifest order.
		async kinds(
			scope: PanelScope = "worktree",
		): Promise<Map<string, PanelKind>> {
			return kindsOf(await registry.manifests, scope);
		},
		contributions: createContributions({
			client: core.client,
			report,
			clear,
			revision: registry.revision,
			viewCommands,
			openWorktree,
			dock,
			reveal,
			openOverview,
			overviewDock,
			overlays,
			sections,
			scenes,
		}),
	};
};

export type PluginsController = ReturnType<typeof createPlugins>;
