import { pluginFileUrl } from "@yaa/contracts/app-urls";
import { errorMessage } from "@yaa/contracts/errors";
import type { IssueSummary } from "@yaa/contracts/issue-tracker";
import type {
	FooterSide,
	PanelScope,
	PluginManifest,
} from "@yaa/contracts/plugin-manifest";
import type { PluginsState } from "@yaa/contracts/plugins";
import type { Project, Worktree } from "@yaa/contracts/projects";
import type { Disposable } from "@yaa/contracts/protocol";
import type {
	CheckoutContext,
	OpenDocument,
	PanelSettings,
	PickSource,
	ProjectSnapshot,
	SectionProjects,
} from "@yaa/plugin-api/ui";
import type { DockController, PanelKind } from "@yaa/ui/dock";
import { SvelteMap } from "svelte/reactivity";
import {
	type Command,
	type Contribution,
	type ListViews,
	overlayLayer,
} from "../commands/index.ts";
import type { CoreConnection } from "../core-connection.ts";
import type { MountedOverlay } from "../overlays/index.ts";
import type { SectionItem } from "../sections/index.ts";
import type { Crumb } from "../shell/crumb.ts";
import type { TerminalLinks } from "../terminals/index.ts";
import { createFooterItemContext } from "./footer-item-context.ts";
import { createOverlayContext } from "./overlay-context.ts";
import PluginPanel from "./PluginPanel.svelte";
import ProjectPluginPanel from "./ProjectPluginPanel.svelte";
import { createPanelContext } from "./panel-context.ts";
import { createPanelHandlers } from "./panel-handlers.ts";
import type { PluginPanels } from "./plugin-panels.ts";
import type { MountedSection, SectionSlots } from "./plugin-sections.ts";
import {
	appSvelteVersion,
	loadPluginUi,
	type PluginUiModule,
	type SvelteMismatch,
	SvelteVersionMismatchError,
} from "./plugin-ui.ts";
import {
	createProjectPanelContext,
	overviewScope,
} from "./project-panel-context.ts";
import { createSectionContext, SECTION_SCOPE } from "./section-context.ts";
import { createSelectedAnnotations } from "./selected-annotations.ts";
import { createShownFiles } from "./shown-files.ts";
import type { NewIssueHost } from "./view-context.ts";
import { createViewMounts } from "./view-mounts.svelte.ts";
import { createViewWorktrees } from "./view-worktree.ts";

export type PluginUiError =
	| {
			kind: "svelte-mismatch";
			mismatch: SvelteMismatch;
			keptPrevious: boolean;
	  }
	| { kind: "load-error"; message: string; keptPrevious: boolean }
	| { kind: "render-error"; message: string };

const toUiError = (error: unknown, keptPrevious: boolean): PluginUiError =>
	error instanceof SvelteVersionMismatchError
		? { kind: "svelte-mismatch", mismatch: error.mismatch, keptPrevious }
		: { kind: "load-error", message: errorMessage(error), keptPrevious };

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
	// A listed project, by id.
	project(id: string): Project | undefined;
	// The project a listed worktree belongs to.
	projectOf(worktree: string): Project | undefined;
	// Shows a page of the settings screen.
	openSettings(page: string): void;
	// Asks what finishing the worktree would lose, and how far to go.
	finishWorktree(project: string, worktree: string): void;
	// Creates a worktree from a ref of the project's origin and opens it.
	createWorktreeFromRef(
		project: string,
		branch: string,
		ref: string,
		command?: string,
	): void;
	// Opens the naming step for a worktree started from an issue.
	createWorktreeFromIssue(project: string, issue: IssueSummary): void;
	// Opens the project's connector choices.
	chooseConnectors(project: string): void;
	newIssue: NewIssueHost;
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
	contextMenu: CheckoutContext["contextMenu"];
	runCommand(command: string): void;
	// Where views register their lists for the app's list keys.
	lists: ListViews;
	sections: {
		activeId(): string;
		show(id: string): void;
		setCrumbs(id: string, crumbs: readonly Crumb[]): void;
	};
	projects: SectionProjects;
};

// The plugins core loaded, as the renderer uses them: their panel kinds,
// overlays, sections and footer items, their commands and keys, their UI
// modules (each loaded lazily when one of its views first renders), and
// dev-mode hot reload swapping UI modules, CSS and manifest registrations in
// place (docs/spec/03-plugins.md).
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
	project,
	projectOf,
	openSettings,
	finishWorktree,
	createWorktreeFromRef,
	createWorktreeFromIssue,
	chooseConnectors,
	newIssue,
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
	lists,
	sections,
	projects,
}: PluginsOptions) => {
	const { client } = core;
	const worktrees = createViewWorktrees(core);
	const viewCommands = createPanelHandlers<void>();
	const panelFiles = createPanelHandlers<OpenDocument>();
	// The panel kind that opens files: the first a plugin declares.
	let opener: string | undefined;
	// The panel kind that shows terminals, found the same way.
	let terminalPanel: string | undefined;
	const shownTerminals = createPanelHandlers<string>();
	const shownFiles = createShownFiles();
	const selectedAnnotations = createSelectedAnnotations();
	// Reactive state for the Plugin Manager panel.
	let coreState = $state.raw<PluginsState>({
		plugins: [],
		refused: [],
		watching: false,
		hostStopped: false,
	});
	const uiErrors = new SvelteMap<string, PluginUiError>();
	// Core is told how each UI went, for whoever writes the plugin.
	const reportUi = (plugin: string, error?: string) => {
		client
			.request("plugins.reportUi", {
				plugin,
				...(error === undefined ? {} : { error }),
			})
			.catch((failure: unknown) =>
				report(`Plugin report failed: ${errorMessage(failure)}`),
			);
	};
	const uiLoaded = (plugin: string) => {
		uiErrors.delete(plugin);
		reportUi(plugin);
	};
	const uiLoadFailed = (
		plugin: string,
		error: unknown,
		keptPrevious: boolean,
	) => {
		uiErrors.set(plugin, toUiError(error, keptPrevious));
		reportUi(plugin, errorMessage(error));
	};
	const uiRenderFailed = (plugin: string, error: unknown) => {
		const message = errorMessage(error);
		uiErrors.set(plugin, { kind: "render-error", message });
		reportUi(plugin, message);
	};
	// The manifests currently active in the renderer (a failed UI reload keeps
	// the previous active manifest running).
	const activeManifests = new Map<string, PluginManifest>();
	const activeRevisions = new Map<string, number>();
	// Which plugin contributes each panel, overlay and section.
	const owners = new Map<string, PluginManifest>();
	const overlayOwners = new Map<string, PluginManifest>();
	const sectionOwners = new Map<string, PluginManifest>();
	const footerOwners = new Map<string, PluginManifest>();
	// The footer items there are on each side, in plugin and manifest order.
	let footerItems = $state.raw<Record<FooterSide, readonly string[]>>({
		left: [],
		right: [],
	});
	const loadedModules = new Map<
		string,
		{ revision: number; module: PluginUiModule }
	>();
	const loadingModules = new Map<
		string,
		Promise<{ revision: number; module: PluginUiModule }>
	>();
	const manifestListeners = new Set<
		(manifests: readonly PluginManifest[]) => void
	>();

	const currentManifests = (): PluginManifest[] =>
		[...activeManifests.values()].sort((a, b) => a.id.localeCompare(b.id));

	const rebuildOwnerMaps = () => {
		owners.clear();
		overlayOwners.clear();
		sectionOwners.clear();
		footerOwners.clear();
		opener = undefined;
		terminalPanel = undefined;
		for (const plugin of currentManifests()) {
			for (const panel of plugin.contributes.panels) {
				owners.set(panel.id, plugin);
				if (panel.opensFiles) opener ??= panel.id;
				if (panel.showsTerminals) terminalPanel ??= panel.id;
			}
			for (const { id } of plugin.contributes.overlays) {
				overlayOwners.set(id, plugin);
			}
			for (const { id } of plugin.contributes.sections) {
				sectionOwners.set(id, plugin);
			}
			for (const { id } of plugin.contributes.footerItems) {
				footerOwners.set(id, plugin);
			}
		}
		const items = currentManifests().flatMap(
			({ contributes }) => contributes.footerItems,
		);
		const on = (side: FooterSide) =>
			items.filter((item) => item.side === side).map(({ id }) => id);
		footerItems = { left: on("left"), right: on("right") };
	};

	const notifyManifests = () => {
		const list = currentManifests();
		for (const listener of manifestListeners) listener(list);
	};

	// The first snapshot core gives; resolves with the initial manifests.
	const first = Promise.withResolvers<readonly PluginManifest[]>();
	const manifests = first.promise;
	let taken = false;
	const take = (initial: PluginsState) => {
		taken = true;
		coreState = initial;
		for (const { manifest, revision } of initial.plugins) {
			activeManifests.set(manifest.id, manifest);
			activeRevisions.set(manifest.id, revision);
		}
		rebuildOwnerMaps();
		const list = currentManifests();
		notifyManifests();
		first.resolve(list);
	};

	const providers = () =>
		manifests.then(() =>
			currentManifests().flatMap(({ id, contributes }) =>
				contributes.providers.map((provider) =>
					provider.icon === undefined
						? provider
						: { ...provider, icon: pluginFileUrl(id, provider.icon) },
				),
			),
		);

	const connectorsList = () =>
		manifests.then(() =>
			currentManifests().flatMap(({ id, contributes }) => {
				const revision = activeRevisions.get(id);
				return contributes.connectors.map((connector) =>
					connector.icon === undefined
						? connector
						: {
								...connector,
								icon: pluginFileUrl(id, connector.icon, revision),
							},
				);
			}),
		);

	const ensureModule = (
		plugin: PluginManifest,
	): Promise<{ revision: number; module: PluginUiModule }> => {
		const existing = loadedModules.get(plugin.id);
		if (existing !== undefined) return Promise.resolve(existing);
		let pending = loadingModules.get(plugin.id);
		if (pending === undefined) {
			const revision = activeRevisions.get(plugin.id) ?? 0;
			const started = loadPluginUi(plugin, revision).then(
				(module) => {
					// A hot reload may have completed while this initial load was in flight.
					if (loadingModules.get(plugin.id) !== started) {
						module.removeStyles();
						const newer = loadedModules.get(plugin.id);
						if (newer !== undefined) return newer;
						throw new Error(`Plugin ${plugin.id} was superseded while loading`);
					}
					const loaded = { revision, module };
					loadedModules.set(plugin.id, loaded);
					loadingModules.delete(plugin.id);
					uiLoaded(plugin.id);
					return loaded;
				},
				(error: unknown) => {
					if (loadingModules.get(plugin.id) === started) {
						loadingModules.delete(plugin.id);
						uiLoadFailed(plugin.id, error, false);
					}
					throw error;
				},
			);
			loadingModules.set(plugin.id, started);
			pending = started;
		}
		return pending;
	};

	const views = createViewMounts({
		// Read only once a view mounts, after the settings exist.
		ready: () => settings.loaded,
		manifest: (id) => activeManifests.get(id),
		module: ensureModule,
		renderFailed: uiRenderFailed,
	});

	// Serializes hot-reload reconciliations so overlapping events never race.
	let reconcileQueue: Promise<void> = manifests.then(() => undefined);

	const reconcile = async (next: PluginsState) => {
		coreState = next;
		const nextIds = new Set(next.plugins.map(({ manifest }) => manifest.id));
		let manifestsDirty = false;

		// Remove plugins that disappeared.
		for (const id of [...activeManifests.keys()]) {
			if (nextIds.has(id)) continue;
			loadedModules.get(id)?.module.removeStyles();
			loadedModules.delete(id);
			loadingModules.delete(id);
			activeManifests.delete(id);
			activeRevisions.delete(id);
			uiErrors.delete(id);
			manifestsDirty = true;
			views.of(id).removed();
		}

		for (const { manifest, revision } of next.plugins) {
			const id = manifest.id;
			const previous = activeManifests.get(id);
			const loaded = loadedModules.get(id);
			const open = views.of(id);
			const needsUiSwap =
				manifest.ui !== undefined &&
				(loaded !== undefined || open.any) &&
				(loaded === undefined || loaded.revision !== revision);

			if (needsUiSwap) {
				try {
					await settings.loaded;
					// Load new JS and new CSS completely before removing the old CSS.
					const nextModule = await loadPluginUi(manifest, revision);
					loaded?.module.removeStyles();
					loadedModules.set(id, { revision, module: nextModule });
					loadingModules.delete(id);
					activeManifests.set(id, manifest);
					activeRevisions.set(id, revision);
					uiLoaded(id);
					manifestsDirty = true;
					rebuildOwnerMaps();
					open.apply(manifest, nextModule);
				} catch (error) {
					uiLoadFailed(id, error, loaded !== undefined);
					if (loaded === undefined) {
						// No working version was running; show the error in mounted slots.
						if (previous === undefined) {
							activeManifests.set(id, manifest);
							activeRevisions.set(id, revision);
							manifestsDirty = true;
						}
						open.fail(error);
					}
					// When a previous version was running, keep it and its manifest intact.
				}
				continue;
			}

			if (manifest.ui === undefined && loaded !== undefined) {
				loaded.module.removeStyles();
				loadedModules.delete(id);
			}
			const revisionChanged = activeRevisions.get(id) !== revision;
			const changed =
				previous === undefined ||
				revisionChanged ||
				JSON.stringify(previous) !== JSON.stringify(manifest);
			if (changed) {
				activeManifests.set(id, manifest);
				activeRevisions.set(id, revision);
				if (manifest.ui === undefined || revisionChanged) uiErrors.delete(id);
				manifestsDirty = true;
			}
		}

		if (manifestsDirty) {
			rebuildOwnerMaps();
			notifyManifests();
		}
	};

	const changed = (next: PluginsState) => {
		reconcileQueue = reconcileQueue
			.then(() => reconcile(next))
			.catch((error: unknown) =>
				report(`Plugin reload failed: ${errorMessage(error)}`),
			);
	};
	client.subscribe("plugins.changed", changed);
	// Read at start and again from a restarted core, whose changes while it
	// was down sent no events.
	const read = () => {
		client.request("plugins.list", {}).then(
			(state) => (taken ? changed(state) : take(state)),
			(error: unknown) => report(`Plugins unreadable: ${errorMessage(error)}`),
		);
	};
	read();
	core.onRestart(read);

	const openDocument = (worktree: string, file: OpenDocument) => {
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

	// The ids of the commands that run in the view or section.
	const declared = (
		{ contributes }: PluginManifest,
		view: "panel" | "overlay" | "section",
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
			connectors: connectorsList,
			commands: viewCommands,
			keysFor,
			contextMenu,
			runCommand,
			lists,
			worktrees: worktrees.view,
			openDocument: (file: OpenDocument) => openDocument(found.id, file),
			openSettings,
			plugin: plugin.id,
			worktree: found,
			project: owner,
			finishWorktree: () => finishWorktree(owner.id, found.id),
			newIssue,
		};
	};

	const panels: PluginPanels = {
		mount(kind, id, frame) {
			const plugin = owners.get(kind);
			if (plugin === undefined) {
				throw new Error(`No plugin contributes the panel ${kind}`);
			}
			return views.mount({
				plugin,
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
								}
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
			const plugin = owners.get(kind);
			if (plugin === undefined) {
				throw new Error(`No plugin contributes the panel ${kind}`);
			}
			return views.mount({
				plugin,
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
							settings,
							connectors: connectorsList,
							providers,
							commands: viewCommands,
							keysFor,
							contextMenu,
							runCommand,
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
							createWorktreeFromRef: (branch, ref, command) =>
								createWorktreeFromRef(projectId, branch, ref, command),
							createWorktreeFromIssue: (issue) =>
								createWorktreeFromIssue(projectId, issue),
							chooseConnectors: () => chooseConnectors(projectId),
							newIssue,
							pick: (source) => {
								if (
									openOverview() === projectId &&
									overlays.openId() === undefined
								) {
									pick(source);
								}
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
	): MountedOverlay => {
		const plugin = overlayOwners.get(overlay);
		if (plugin === undefined) {
			throw new Error(`No plugin contributes the overlay ${overlay}`);
		}
		return views.mount({
			plugin,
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
	};

	const mountFooterItem = (item: string, id: string) => {
		const plugin = footerOwners.get(item);
		if (plugin === undefined) {
			throw new Error(`No plugin contributes the footer item ${item}`);
		}
		return views.mount({
			plugin,
			title: ({ contributes }) =>
				contributes.footerItems.find((listed) => listed.id === item)?.title,
			prepare(_manifest, module) {
				const component = module.footerItem(item);
				return () => ({
					component,
					...createFooterItemContext({
						core,
						connectors: connectorsList,
						worktree: listed(id),
						project: listedProjectOf(id),
						providers,
						showPanel: (kind) => goToPanel(id, kind),
					}),
				});
			},
		});
	};

	const kindsOf = (
		list: readonly PluginManifest[],
		scope: PanelScope = "worktree",
	): Map<string, PanelKind> =>
		new Map(
			list.flatMap(({ id, contributes }) => {
				const revision = activeRevisions.get(id);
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
				const revision = activeRevisions.get(id);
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
			const revision = activeRevisions.get(id);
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
		const plugin = sectionOwners.get(sectionId);
		if (plugin === undefined) {
			throw new Error(`No plugin contributes the section ${sectionId}`);
		}
		const contributed = ({ contributes }: PluginManifest) =>
			contributes.sections.find((listed) => listed.id === sectionId);
		return views.mount({
			plugin,
			title: (manifest) => contributed(manifest)?.title,
			prepare(manifest, module) {
				const component = module.section(sectionId);
				const section = contributed(manifest);
				if (section === undefined) {
					throw new Error(`No plugin contributes the section ${sectionId}`);
				}
				return () => {
					const commandIds = declared(manifest, "section", sectionId);
					const revision = activeRevisions.get(manifest.id);
					const next = createSectionContext({
						core,
						settings,
						connectors: connectorsList,
						commands: viewCommands,
						keysFor,
						runCommand,
						lists,
						pick: (source) => {
							if (
								sections.activeId() === sectionId &&
								overlays.openId() === undefined
							) {
								pick(source);
							}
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
		manifests,
		// The checkouts whose views are on screen, which hear of file changes;
		// the others hear once they show again.
		showCheckouts: worktrees.show,
		// Every connector the loaded plugins contribute, with icon URLs.
		connectors: connectorsList,
		onManifestsChanged(listener: (list: readonly PluginManifest[]) => void) {
			manifestListeners.add(listener);
		},
		get state(): PluginsState {
			return coreState;
		},
		get appSvelteVersion() {
			return appSvelteVersion;
		},
		uiError: (id: string): PluginUiError | undefined => uiErrors.get(id),
		revisionOf: (id: string): number => activeRevisions.get(id) ?? 0,
		panels,
		mountOverlay,
		mountSection,
		showTerminal,
		get footerItems() {
			return footerItems;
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
			return kindsOf(await manifests, scope);
		},
		// A plugin's commands, which run in the plugin host or in one of its
		// panels, overlays or sections, its keys and its groups of the leader menu.
		contributions({ id: plugin, contributes }: PluginManifest): Contribution {
			const revision = activeRevisions.get(plugin);
			const file = (path: string) => pluginFileUrl(plugin, path, revision);
			return {
				commands: contributes.commands.map(
					({
						panel,
						overlay,
						section,
						reveal: reveals,
						icon,
						...listed
					}): Command => {
						const shown =
							icon ??
							contributes.panels.find(({ id }) => id === panel)?.icon ??
							contributes.sections.find(({ id }) => id === section)?.icon;
						const command = {
							...listed,
							...(shown === undefined ? {} : { icon: file(shown) }),
						};
						if (panel !== undefined) {
							const scopes = contributes.panels.find(({ id }) => id === panel)
								?.scopes ?? ["worktree"];
							// The open worktree or project overview, when the command can run there.
							const target = ():
								| { kind: "worktree"; scope: string; id: string }
								| { kind: "project"; scope: string }
								| undefined => {
								const open = openWorktree();
								if (open !== undefined && scopes.includes("worktree")) {
									// A panel that waits for its view handles nothing.
									const there = reveals
										? dock(open) !== undefined
										: viewCommands.handles(open, command.id) &&
											dock(open)?.open.includes(panel);
									return there
										? { kind: "worktree", scope: open, id: open }
										: undefined;
								}
								const projectId = openOverview();
								if (
									projectId !== undefined &&
									scopes.includes("project") &&
									!reveals
								) {
									const scope = overviewScope(projectId);
									const there =
										viewCommands.handles(scope, command.id) &&
										overviewDock(projectId)?.open.includes(panel);
									return there ? { kind: "project", scope } : undefined;
								}
								return undefined;
							};
							return {
								...command,
								panel,
								enabled: () => target() !== undefined,
								run: () => {
									const resolved = target();
									if (resolved === undefined) return;
									if (resolved.kind === "worktree" && reveals) {
										reveal(resolved.id, panel, true);
									}
									viewCommands.deliver(resolved.scope, command.id);
								},
							};
						}
						if (overlay !== undefined) {
							const target = () => {
								const shown = overlays.onScreen();
								if (shown === undefined) return undefined;
								const there =
									reveals || viewCommands.handles(shown, command.id);
								return there ? shown : undefined;
							};
							return {
								...command,
								overlay,
								enabled: () => target() !== undefined,
								// A command that reveals its overlay has keys under every
								// layer until the overlay is open.
								layer: () =>
									overlays.openId() === overlay
										? overlayLayer(overlay)
										: undefined,
								run: () => {
									const shown = target();
									if (shown === undefined) return;
									if (reveals) overlays.show(overlay);
									viewCommands.deliver(shown, command.id);
								},
							};
						}
						if (section !== undefined) {
							const target = () => {
								const there =
									reveals ||
									(sections.activeId() === section &&
										viewCommands.handles(SECTION_SCOPE, command.id));
								return there ? section : undefined;
							};
							return {
								...command,
								section,
								enabled: () => target() !== undefined,
								run: () => {
									if (target() === undefined) return;
									if (reveals) sections.show(section);
									viewCommands.deliver(SECTION_SCOPE, command.id);
								},
							};
						}
						return {
							...command,
							run: () => {
								const key = `command:${command.id}`;
								client
									.request("plugins.runCommand", { command: command.id })
									.then(
										() => clear(key),
										(error: unknown) =>
											report(
												`${command.title ?? command.id} failed: ${errorMessage(error)}`,
												key,
											),
									);
							},
						};
					},
				),
				keybindings: [
					...contributes.keybindings,
					...contributes.panels.flatMap(({ id, goToKeys = [] }) =>
						goToKeys.map((key) => ({ key, command: `panel.show.${id}` })),
					),
					...contributes.sections.flatMap(({ id, goToKeys = [] }) =>
						goToKeys.map((key) => ({ key, command: `section.show.${id}` })),
					),
				],
				keyGroups: contributes.keyGroups.map((group) => ({
					...group,
					icon: file(group.icon),
				})),
				menus: contributes.menus,
			};
		},
	};
};

export type PluginsController = ReturnType<typeof createPlugins>;
