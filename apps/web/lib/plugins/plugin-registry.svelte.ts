import { pluginFileUrl } from "@yaa/contracts/app-urls";
import { errorMessage } from "@yaa/contracts/errors";
import type {
	FooterSide,
	PluginManifest,
} from "@yaa/contracts/plugin-manifest";
import type { PluginsState } from "@yaa/contracts/plugins";
import { SvelteMap } from "svelte/reactivity";
import type { CoreConnection } from "../core-connection.ts";
import { pluginStep } from "./plugin-reload.ts";
import {
	loadPluginUi,
	type PluginUiModule,
	type SvelteMismatch,
	SvelteVersionMismatchError,
} from "./plugin-ui.ts";
import { createViewMounts } from "./view-mounts.svelte.ts";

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

// The views a plugin contributes, by id, as an error names them.
const CONTRIBUTED = {
	panel: "panel",
	overlay: "overlay",
	section: "section",
	footerItem: "footer item",
	scene: "scene",
	workflowView: "workflow view",
} as const;
export type Contributed = keyof typeof CONTRIBUTED;

type Loaded = { revision: number; module: PluginUiModule };

type RegistryOptions = {
	core: CoreConnection;
	// `loaded` settles once the settings are read, which views need.
	settings: { loaded: Promise<unknown> };
	report(message: string): void;
};

// The plugins the renderer runs: their manifests and revisions as core
// reports them, which plugin owns each view, their UI modules (loaded when a
// view first needs one) and the views mounted from them. A dev-mode change
// from core swaps a rebuilt UI into its views in place, keeping a working
// one when the new one fails (docs/spec/03-plugins.md).
export const createPluginRegistry = ({
	core,
	settings,
	report,
}: RegistryOptions) => {
	const { client } = core;
	let state = $state.raw<PluginsState>({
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
	const owners: Record<Contributed, Map<string, PluginManifest>> = {
		panel: new Map(),
		overlay: new Map(),
		section: new Map(),
		footerItem: new Map(),
		scene: new Map(),
		workflowView: new Map(),
	};
	// The panel kind that opens files: the first a plugin declares.
	let opener: string | undefined;
	// The panel kind that shows terminals, found the same way.
	let terminalPanel: string | undefined;
	// The footer items there are on each side, in plugin and manifest order.
	let footerItems = $state.raw<Record<FooterSide, readonly string[]>>({
		left: [],
		right: [],
	});
	const loadedModules = new Map<string, Loaded>();
	const loadingModules = new Map<string, Promise<Loaded>>();
	const manifestListeners = new Set<
		(manifests: readonly PluginManifest[]) => void
	>();

	const current = (): PluginManifest[] =>
		[...activeManifests.values()].sort((a, b) => a.id.localeCompare(b.id));

	const rebuildOwners = () => {
		for (const map of Object.values(owners)) map.clear();
		opener = undefined;
		terminalPanel = undefined;
		for (const plugin of current()) {
			const { contributes } = plugin;
			for (const panel of contributes.panels) {
				owners.panel.set(panel.id, plugin);
				if (panel.opensFiles) opener ??= panel.id;
				if (panel.showsTerminals) terminalPanel ??= panel.id;
			}
			for (const { id } of contributes.overlays) owners.overlay.set(id, plugin);
			for (const { id } of contributes.sections) owners.section.set(id, plugin);
			for (const { id } of contributes.footerItems) {
				owners.footerItem.set(id, plugin);
			}
			for (const { id } of contributes.scenes) owners.scene.set(id, plugin);
			for (const { id } of contributes.workflowViews) {
				owners.workflowView.set(id, plugin);
			}
		}
		const items = current().flatMap(
			({ contributes }) => contributes.footerItems,
		);
		const on = (side: FooterSide) =>
			items.filter((item) => item.side === side).map(({ id }) => id);
		footerItems = { left: on("left"), right: on("right") };
	};

	const notifyManifests = () => {
		const list = current();
		for (const listener of manifestListeners) listener(list);
	};

	const activate = (manifest: PluginManifest, revision: number) => {
		activeManifests.set(manifest.id, manifest);
		activeRevisions.set(manifest.id, revision);
	};

	// The first snapshot core gives; resolves with the initial manifests.
	const first = Promise.withResolvers<readonly PluginManifest[]>();
	const manifests = first.promise;
	let taken = false;
	const take = (initial: PluginsState) => {
		taken = true;
		state = initial;
		for (const { manifest, revision } of initial.plugins) {
			activate(manifest, revision);
		}
		rebuildOwners();
		notifyManifests();
		first.resolve(current());
	};

	const module = (plugin: PluginManifest): Promise<Loaded> => {
		const existing = loadedModules.get(plugin.id);
		if (existing !== undefined) return Promise.resolve(existing);
		let pending = loadingModules.get(plugin.id);
		if (pending === undefined) {
			const revision = activeRevisions.get(plugin.id) ?? 0;
			const started = loadPluginUi(plugin, revision).then(
				(loading) => {
					// A hot reload may have completed while this initial load was in flight.
					if (loadingModules.get(plugin.id) !== started) {
						loading.removeStyles();
						const newer = loadedModules.get(plugin.id);
						if (newer !== undefined) return newer;
						throw new Error(`Plugin ${plugin.id} was superseded while loading`);
					}
					const loaded = { revision, module: loading };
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
		module,
		renderFailed: uiRenderFailed,
	});

	const remove = (id: string) => {
		loadedModules.get(id)?.module.removeStyles();
		loadedModules.delete(id);
		loadingModules.delete(id);
		activeManifests.delete(id);
		activeRevisions.delete(id);
		uiErrors.delete(id);
		views.of(id).removed();
	};

	// Loads the new JS and CSS completely before removing the old CSS, and
	// keeps a working UI when the new one fails. Says whether the active
	// manifests changed.
	const swap = async (
		manifest: PluginManifest,
		revision: number,
	): Promise<boolean> => {
		const { id } = manifest;
		const loaded = loadedModules.get(id);
		const open = views.of(id);
		try {
			await settings.loaded;
			const next = await loadPluginUi(manifest, revision);
			loaded?.module.removeStyles();
			loadedModules.set(id, { revision, module: next });
			loadingModules.delete(id);
			activate(manifest, revision);
			uiLoaded(id);
			rebuildOwners();
			open.apply(manifest, next);
			return true;
		} catch (error) {
			uiLoadFailed(id, error, loaded !== undefined);
			if (loaded !== undefined) return false;
			// No working version was running; show the error in mounted slots.
			const added = !activeManifests.has(id);
			if (added) activate(manifest, revision);
			open.fail(error);
			return added;
		}
	};

	const reconcile = async (next: PluginsState) => {
		state = next;
		const nextIds = new Set(next.plugins.map(({ manifest }) => manifest.id));
		let dirty = false;
		for (const id of [...activeManifests.keys()]) {
			if (nextIds.has(id)) continue;
			remove(id);
			dirty = true;
		}
		for (const { manifest, revision } of next.plugins) {
			const { id } = manifest;
			const step = pluginStep(
				{
					manifest: activeManifests.get(id),
					revision: activeRevisions.get(id),
					loadedRevision: loadedModules.get(id)?.revision,
					open: views.of(id).any,
				},
				{ manifest, revision },
			);
			if (step.kind === "swap") {
				if (await swap(manifest, revision)) dirty = true;
				continue;
			}
			if (step.dropModule) {
				loadedModules.get(id)?.module.removeStyles();
				loadedModules.delete(id);
			}
			if (step.changed) {
				activate(manifest, revision);
				if (step.clearError) uiErrors.delete(id);
				dirty = true;
			}
		}
		if (dirty) {
			rebuildOwners();
			notifyManifests();
		}
	};

	// Serializes hot-reload reconciliations so overlapping events never race.
	let queue: Promise<void> = manifests.then(() => undefined);
	const changed = (next: PluginsState) => {
		queue = queue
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
			(listed) => (taken ? changed(listed) : take(listed)),
			(error: unknown) => report(`Plugins unreadable: ${errorMessage(error)}`),
		);
	};
	read();
	core.onRestart(read);

	return {
		manifests,
		current,
		revision: (id: string) => activeRevisions.get(id),
		// The plugin that contributes the view, or an error naming it.
		owner(what: Contributed, id: string): PluginManifest {
			const plugin = owners[what].get(id);
			if (plugin === undefined) {
				throw new Error(`No plugin contributes the ${CONTRIBUTED[what]} ${id}`);
			}
			return plugin;
		},
		get opener() {
			return opener;
		},
		get terminalPanel() {
			return terminalPanel;
		},
		get footerItems() {
			return footerItems;
		},
		get state(): PluginsState {
			return state;
		},
		uiError: (id: string): PluginUiError | undefined => uiErrors.get(id),
		onManifestsChanged(listener: (list: readonly PluginManifest[]) => void) {
			manifestListeners.add(listener);
		},
		providers: () =>
			manifests.then(() =>
				current().flatMap(({ id, contributes }) =>
					contributes.providers.map((provider) =>
						provider.icon === undefined
							? provider
							: { ...provider, icon: pluginFileUrl(id, provider.icon) },
					),
				),
			),
		connectors: () =>
			manifests.then(() =>
				current().flatMap(({ id, contributes }) => {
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
			),
		views,
	};
};

export type PluginRegistry = ReturnType<typeof createPluginRegistry>;
