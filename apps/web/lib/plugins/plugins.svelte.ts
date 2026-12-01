import { pluginFileUrl } from "@yaa/contracts/app-urls";
import { errorMessage } from "@yaa/contracts/errors";
import type { PluginManifest } from "@yaa/contracts/plugin-manifest";
import type { PluginsState } from "@yaa/contracts/plugins";
import type { Worktree } from "@yaa/contracts/projects";
import type {
	OpenDocument,
	PanelSettings,
	PickSource,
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
import type { MountedOverlay, MountedOverlayState } from "../overlays/index.ts";
import type { SectionItem } from "../sections/index.ts";
import type { Crumb } from "../shell/crumb.ts";
import type { TerminalLinks } from "../terminals/index.ts";
import { createOverlayContext } from "./overlay-context.ts";
import PluginPanel from "./PluginPanel.svelte";
import { createPanelContext } from "./panel-context.ts";
import { createPanelHandlers } from "./panel-handlers.ts";
import type {
	MountedPanel,
	MountedPanelState,
	PluginPanels,
} from "./plugin-panels.ts";
import type {
	MountedSection,
	MountedSectionState,
	SectionSlots,
} from "./plugin-sections.ts";
import {
	appSvelteVersion,
	loadPluginUi,
	type PluginUiModule,
	type SvelteMismatch,
	SvelteVersionMismatchError,
} from "./plugin-ui.ts";
import { createSectionContext, SECTION_SCOPE } from "./section-context.ts";
import { createShownFiles } from "./shown-files.ts";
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
	// Shows a failure the user should see, such as a command that failed.
	report(message: string): void;
	// A listed worktree, by id.
	worktree(id: string): Worktree | undefined;
	// The worktree whose grid is open, if one is.
	openWorktree(): string | undefined;
	// A worktree's dock, once it is there.
	dock(worktree: string): DockController | undefined;
	// Brings a panel of the worktree into view, in whichever view has it.
	reveal(worktree: string, kind: string, takeOver: boolean): void;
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
	// Where views register their lists for the app's list keys.
	lists: ListViews;
	sections: {
		activeId(): string;
		show(id: string): void;
		setCrumbs(id: string, crumbs: readonly Crumb[]): void;
	};
	projects: SectionProjects;
};

type MountedPanelInstance = {
	pluginId: string;
	kind: string;
	apply(manifest: PluginManifest, module: PluginUiModule): void;
	fail(error: unknown): void;
};

type MountedOverlayInstance = {
	pluginId: string;
	id: string;
	apply(manifest: PluginManifest, module: PluginUiModule): void;
	fail(error: unknown): void;
	close(): void;
};

type MountedSectionInstance = {
	pluginId: string;
	id: string;
	apply(manifest: PluginManifest, module: PluginUiModule): void;
	fail(error: unknown): void;
};

// The plugins core loaded, as the renderer uses them: their panel kinds,
// overlays and sections, their commands and keys, their UI modules (each
// loaded lazily when one of its views first renders), and dev-mode hot reload
// swapping UI modules, CSS and manifest registrations in place
// (docs/spec/03-plugins.md).
export const createPlugins = ({
	core,
	terminals,
	settings,
	report,
	worktree,
	openWorktree,
	dock,
	reveal,
	overlays,
	pick,
	keysFor,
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
	const loadedModules = new Map<
		string,
		{ revision: number; module: PluginUiModule }
	>();
	const loadingModules = new Map<
		string,
		Promise<{ revision: number; module: PluginUiModule }>
	>();
	const mountedPanels = new Set<MountedPanelInstance>();
	const mountedOverlays = new Set<MountedOverlayInstance>();
	const mountedSections = new Set<MountedSectionInstance>();
	const manifestListeners = new Set<
		(manifests: readonly PluginManifest[]) => void
	>();
	// Monotonic key so every mount or swap resets the panel's error boundary.
	let swapVersion = 0;

	const currentManifests = (): PluginManifest[] =>
		[...activeManifests.values()].sort((a, b) => a.id.localeCompare(b.id));

	const rebuildOwnerMaps = () => {
		owners.clear();
		overlayOwners.clear();
		sectionOwners.clear();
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
		}
	};

	const notifyManifests = () => {
		const list = currentManifests();
		for (const listener of manifestListeners) listener(list);
	};

	// First snapshot from core; resolves with the initial manifests.
	const manifests: Promise<readonly PluginManifest[]> = client
		.request("plugins.list", {})
		.then((initial) => {
			coreState = initial;
			for (const { manifest, revision } of initial.plugins) {
				activeManifests.set(manifest.id, manifest);
				activeRevisions.set(manifest.id, revision);
			}
			rebuildOwnerMaps();
			const list = currentManifests();
			notifyManifests();
			return list;
		});
	// Callers awaiting `manifests` handle failures; avoid unhandled rejections.
	manifests.catch(() => undefined);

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

	// Serializes hot-reload reconciliations so overlapping events never race.
	let reconcileQueue: Promise<void> = manifests.then(
		() => undefined,
		() => undefined,
	);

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
			for (const overlay of [...mountedOverlays]) {
				if (overlay.pluginId === id) overlay.close();
			}
		}

		for (const { manifest, revision } of next.plugins) {
			const id = manifest.id;
			const previous = activeManifests.get(id);
			const loaded = loadedModules.get(id);
			const panelsOfPlugin = [...mountedPanels].filter(
				(panel) => panel.pluginId === id,
			);
			const overlaysOfPlugin = [...mountedOverlays].filter(
				(overlay) => overlay.pluginId === id,
			);
			const sectionsOfPlugin = [...mountedSections].filter(
				(section) => section.pluginId === id,
			);
			const needsUiSwap =
				manifest.ui !== undefined &&
				(loaded !== undefined ||
					panelsOfPlugin.length > 0 ||
					overlaysOfPlugin.length > 0 ||
					sectionsOfPlugin.length > 0) &&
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
					for (const panel of panelsOfPlugin) {
						if (manifest.contributes.panels.some((p) => p.id === panel.kind)) {
							panel.apply(manifest, nextModule);
						}
					}
					for (const overlay of overlaysOfPlugin) {
						if (
							manifest.contributes.overlays.some((o) => o.id === overlay.id)
						) {
							overlay.apply(manifest, nextModule);
						} else {
							overlay.close();
						}
					}
					for (const section of sectionsOfPlugin) {
						if (
							manifest.contributes.sections.some((s) => s.id === section.id)
						) {
							section.apply(manifest, nextModule);
						}
					}
				} catch (error) {
					uiLoadFailed(id, error, loaded !== undefined);
					if (loaded === undefined) {
						// No working version was running; show the error in mounted slots.
						if (previous === undefined) {
							activeManifests.set(id, manifest);
							activeRevisions.set(id, revision);
							manifestsDirty = true;
						}
						for (const panel of panelsOfPlugin) panel.fail(error);
						for (const overlay of overlaysOfPlugin) overlay.fail(error);
						for (const section of sectionsOfPlugin) section.fail(error);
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

	client.subscribe("plugins.changed", (next) => {
		reconcileQueue = reconcileQueue
			.then(() => reconcile(next))
			.catch((error: unknown) =>
				report(`Plugin reload failed: ${errorMessage(error)}`),
			);
	});

	const openDocument = (worktree: string, file: OpenDocument) => {
		if (opener === undefined || dock(worktree) === undefined) {
			report(`Nothing can open ${file.target.path}`);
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
		return {
			core,
			settings,
			commands: viewCommands,
			keysFor,
			lists,
			worktrees,
			openDocument: (file: OpenDocument) => openDocument(found.id, file),
			plugin: plugin.id,
			worktree: found,
		};
	};

	const panels: PluginPanels = {
		mount(kind, id, frame): MountedPanel {
			const plugin = owners.get(kind);
			if (plugin === undefined) {
				throw new Error(`No plugin contributes the panel ${kind}`);
			}
			let state = $state.raw<MountedPanelState>({
				status: "loading",
				version: ++swapVersion,
			});
			let disposeContext: (() => void) | undefined;
			let disposed = false;

			let applied = false;
			const apply = (manifest: PluginManifest, module: PluginUiModule) => {
				if (disposed) return;
				applied = true;
				let component: ReturnType<PluginUiModule["panel"]>;
				try {
					component = module.panel(kind);
				} catch (error) {
					fail(error);
					return;
				}
				// Dispose previous context before mounting the next version so
				// commands, file watches and headers do not clash.
				disposeContext?.();
				disposeContext = undefined;
				const next = createPanelContext({
					...viewOptions(manifest, id),
					terminals,
					files: panelFiles,
					shownTerminals,
					showTerminal: (terminal) => showTerminal(id, terminal),
					pick: (source) => {
						// An overlay owns the keyboard, so the palette waits for none.
						if (openWorktree() === id && overlays.openId() === undefined) {
							pick(source);
						}
					},
					frame,
					providers,
					shownFiles,
					kind,
					declared: declared(manifest, "panel", kind),
				});
				disposeContext = next.dispose;
				state = {
					status: "ready",
					version: ++swapVersion,
					context: next.context,
					component,
				};
			};

			const fail = (error: unknown) => {
				if (disposed) return;
				disposeContext?.();
				disposeContext = undefined;
				state = {
					status: "error",
					version: ++swapVersion,
					message: errorMessage(error),
				};
			};

			const instance: MountedPanelInstance = {
				pluginId: plugin.id,
				kind,
				apply,
				fail,
			};
			mountedPanels.add(instance);

			settings.loaded
				.then(() => ensureModule(activeManifests.get(plugin.id) ?? plugin))
				.then(
					({ module }) => {
						// A hot reload may already have applied a newer version.
						if (applied) return;
						const latest = activeManifests.get(plugin.id) ?? plugin;
						apply(latest, module);
					},
					(error: unknown) => {
						if (!applied) fail(error);
					},
				);

			return {
				get state() {
					return state;
				},
				reportRenderError(error) {
					uiRenderFailed(plugin.id, error);
				},
				dispose() {
					disposed = true;
					mountedPanels.delete(instance);
					disposeContext?.();
					disposeContext = undefined;
				},
			};
		},
	};

	const mountOverlay = (
		overlay: string,
		id: string,
		close: () => void,
	): MountedOverlay => {
		const plugin = overlayOwners.get(overlay);
		const initialTitle = plugin?.contributes.overlays.find(
			(listed) => listed.id === overlay,
		)?.title;
		if (plugin === undefined || initialTitle === undefined) {
			throw new Error(`No plugin contributes the overlay ${overlay}`);
		}
		let state = $state.raw<MountedOverlayState>({
			status: "loading",
			version: ++swapVersion,
			title: initialTitle,
		});
		let disposeContext: (() => void) | undefined;
		let commandIds = declared(plugin, "overlay", overlay);
		let disposed = false;

		const cleanup = () => {
			viewCommands.drop(id, commandIds);
			disposeContext?.();
			disposeContext = undefined;
		};

		let overlayApplied = false;
		const apply = (manifest: PluginManifest, module: PluginUiModule) => {
			if (disposed) return;
			overlayApplied = true;
			const title =
				manifest.contributes.overlays.find((listed) => listed.id === overlay)
					?.title ?? initialTitle;
			let component: ReturnType<PluginUiModule["overlay"]>;
			try {
				component = module.overlay(overlay);
			} catch (error) {
				fail(error);
				return;
			}
			cleanup();
			commandIds = declared(manifest, "overlay", overlay);
			const next = createOverlayContext({
				...viewOptions(manifest, id),
				view: overlay,
				declared: commandIds,
				close,
			});
			disposeContext = next.dispose;
			state = {
				status: "ready",
				version: ++swapVersion,
				title,
				context: next.context,
				component,
			};
		};

		const fail = (error: unknown) => {
			if (disposed) return;
			cleanup();
			state = {
				status: "error",
				version: ++swapVersion,
				title: state.title,
				message: errorMessage(error),
			};
		};

		const instance: MountedOverlayInstance = {
			pluginId: plugin.id,
			id: overlay,
			apply,
			fail,
			close,
		};
		mountedOverlays.add(instance);

		settings.loaded
			.then(() => ensureModule(activeManifests.get(plugin.id) ?? plugin))
			.then(
				({ module }) => {
					if (overlayApplied) return;
					const latest = activeManifests.get(plugin.id) ?? plugin;
					apply(latest, module);
				},
				(error: unknown) => {
					if (!overlayApplied) fail(error);
				},
			);

		return {
			get state() {
				return state;
			},
			reportRenderError(error) {
				uiRenderFailed(plugin.id, error);
			},
			dispose() {
				disposed = true;
				mountedOverlays.delete(instance);
				cleanup();
			},
		};
	};

	const kindsOf = (list: readonly PluginManifest[]): Map<string, PanelKind> =>
		new Map(
			list.flatMap(({ id, contributes }) => {
				const revision = activeRevisions.get(id);
				return contributes.panels.map(
					(panel) =>
						[
							panel.id,
							{
								title: panel.title,
								category: panel.category,
								icon: pluginFileUrl(id, panel.icon, revision),
								component: PluginPanel,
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
		const initial = plugin?.contributes.sections.find(
			(listed) => listed.id === sectionId,
		);
		if (plugin === undefined || initial === undefined) {
			throw new Error(`No plugin contributes the section ${sectionId}`);
		}
		let state = $state.raw<MountedSectionState>({
			status: "loading",
			version: ++swapVersion,
			title: initial.title,
		});
		let disposeContext: (() => void) | undefined;
		let commandIds = declared(plugin, "section", sectionId);
		let disposed = false;

		const cleanup = () => {
			viewCommands.drop(SECTION_SCOPE, commandIds);
			disposeContext?.();
			disposeContext = undefined;
		};

		let sectionApplied = false;
		const apply = (manifest: PluginManifest, module: PluginUiModule) => {
			if (disposed) return;
			sectionApplied = true;
			const contributed =
				manifest.contributes.sections.find(
					(listed) => listed.id === sectionId,
				) ?? initial;
			let component: ReturnType<PluginUiModule["section"]>;
			try {
				component = module.section(sectionId);
			} catch (error) {
				fail(error);
				return;
			}
			cleanup();
			commandIds = declared(manifest, "section", sectionId);
			const revision = activeRevisions.get(manifest.id);
			const next = createSectionContext({
				core,
				settings,
				commands: viewCommands,
				keysFor,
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
				sectionTitle: contributed.title,
				sectionIcon: pluginFileUrl(manifest.id, contributed.icon, revision),
				declared: commandIds,
				slots,
				onCrumbs: (crumbs) => sections.setCrumbs(sectionId, crumbs),
			});
			disposeContext = next.dispose;
			state = {
				status: "ready",
				version: ++swapVersion,
				title: contributed.title,
				context: next.context,
				component,
			};
		};

		const fail = (error: unknown) => {
			if (disposed) return;
			cleanup();
			state = {
				status: "error",
				version: ++swapVersion,
				title: state.title,
				message: errorMessage(error),
			};
		};

		const instance: MountedSectionInstance = {
			pluginId: plugin.id,
			id: sectionId,
			apply,
			fail,
		};
		mountedSections.add(instance);

		settings.loaded
			.then(() => ensureModule(activeManifests.get(plugin.id) ?? plugin))
			.then(
				({ module }) => {
					if (sectionApplied) return;
					const latest = activeManifests.get(plugin.id) ?? plugin;
					apply(latest, module);
				},
				(error: unknown) => {
					if (!sectionApplied) fail(error);
				},
			);

		return {
			get state() {
				return state;
			},
			reportRenderError(error) {
				uiRenderFailed(plugin.id, error);
			},
			dispose() {
				disposed = true;
				mountedSections.delete(instance);
				cleanup();
			},
		};
	};

	return {
		manifests,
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
		sectionList: (sectionId: string) => lists.of(SECTION_SCOPE, sectionId),
		kindsOf,
		sectionsOf,
		// The panel kinds plugins contribute, in plugin and manifest order.
		async kinds(): Promise<Map<string, PanelKind>> {
			return kindsOf(await manifests);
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
							// The open worktree, when the command can run there.
							const target = () => {
								const open = openWorktree();
								if (open === undefined) return undefined;
								// A panel that waits for its view handles nothing.
								const there = reveals
									? dock(open) !== undefined
									: viewCommands.handles(open, command.id) &&
										dock(open)?.open.includes(panel);
								return there ? open : undefined;
							};
							return {
								...command,
								panel,
								enabled: () => target() !== undefined,
								run: () => {
									const open = target();
									if (open === undefined) return;
									if (reveals) reveal(open, panel, true);
									viewCommands.deliver(open, command.id);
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
								client
									.request("plugins.runCommand", { command: command.id })
									.catch((error: unknown) =>
										report(
											`${command.title ?? command.id} failed: ${errorMessage(error)}`,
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
			};
		},
	};
};

export type PluginsController = ReturnType<typeof createPlugins>;
