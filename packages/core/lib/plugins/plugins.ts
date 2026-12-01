import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { errorMessage } from "@yaa/contracts/errors";
import { errorData, type Logger, type LogRecord } from "@yaa/contracts/log";
import type { PluginEvent } from "@yaa/contracts/plugin-host-protocol";
import type { PluginManifest } from "@yaa/contracts/plugin-manifest";
import type {
	LoadedPlugin,
	PluginProblems,
	PluginsState,
	PluginWatchEvent,
	PluginWatcher,
	StartPluginWatcher,
} from "@yaa/contracts/plugins";
import type { SwitchedOff } from "@yaa/contracts/providers";
import * as z from "zod";
import { type AgentLaunch, nodeLaunch } from "../agents/agent-launch.ts";
import { createPluginHostSupervisor } from "./plugin-host-supervisor.ts";
import { readPluginFolder, readPluginFolders } from "./read-plugin-folders.ts";
import {
	formatPluginProblems,
	manifestChanges,
	resolvePlugins,
	resolveSinglePlugin,
} from "./resolve-plugins.ts";

const watcherModuleSchema = z.object({
	startPluginWatcher: z.custom<StartPluginWatcher>(
		(value) => typeof value === "function",
		"Expected startPluginWatcher function",
	),
});

export type PluginManagerOptions = {
	// The folder of built-in plugins, one folder per plugin.
	dir: string;
	// Whether the plugins for dev mode only are loaded.
	dev: boolean;
	// Path to the dev-only plugin watcher module; absent in production.
	pluginWatcher?: string;
	log: Logger;
	// Asks main to fork or stop a plugin host.
	requestHost(): void;
	stopHost(): void;
	// The host's log lines.
	write(record: LogRecord): void;
	// An event a plugin's backend sends its UI.
	onEvent(event: PluginEvent): void;
	// The host went away, with everything its plugins held.
	onLost(): void;
};

type ManagedPlugin = {
	manifest: PluginManifest;
	revision: number;
	active: boolean;
	buildError?: string;
	activationError?: string;
};

// The plugin manager (docs/spec/03-plugins.md): reads the plugin folders at
// start, activates backend modules in the host on demand, and in dev mode
// watches plugin folders to hot-reload UI modules and restart the host on
// backend changes (docs/decisions/0049-plugin-reload-restarts-the-host.md).
export const createPluginManager = ({
	dir,
	dev,
	pluginWatcher,
	log,
	requestHost,
	stopHost,
	write,
	onEvent,
	onLost,
}: PluginManagerOptions) => {
	const { plugins: found, refused: initialRefused } = resolvePlugins(
		readPluginFolders(dir),
	);
	const initial = found.filter(({ devOnly }) => dev || !devOnly);
	for (const { folder, problems } of initialRefused) {
		log.warn(`plugin ${folder} was not loaded`, { dir, problems });
	}
	log.info("plugins loaded", { dir, plugins: initial.map(({ id }) => id) });

	const loaded = new Map<string, ManagedPlugin>(
		initial.map((manifest) => [
			manifest.id,
			{ manifest, revision: 0, active: false },
		]),
	);
	const refused = new Map<string, PluginProblems>(
		initialRefused.map((entry) => [entry.folder, entry]),
	);
	let watching = false;
	let watcher: PluginWatcher | undefined;

	const owners = new Map<string, PluginManifest>();
	const providers = new Map<string, PluginManifest>();
	const changeListeners = new Set<(state: PluginsState) => void>();
	const manifestListeners = new Set<
		(plugins: readonly PluginManifest[]) => void
	>();

	const currentManifests = (): PluginManifest[] =>
		[...loaded.values()]
			.sort((a, b) => a.manifest.id.localeCompare(b.manifest.id))
			.map(({ manifest }) => manifest);

	const rebuildIndexes = () => {
		owners.clear();
		providers.clear();
		for (const plugin of currentManifests()) {
			for (const { id, panel, overlay } of plugin.contributes.commands) {
				if (panel === undefined && overlay === undefined) {
					owners.set(id, plugin);
				}
			}
			for (const { id } of plugin.contributes.providers) {
				providers.set(id, plugin);
			}
		}
	};
	rebuildIndexes();

	const state = (): PluginsState => ({
		plugins: [...loaded.values()]
			.sort((a, b) => a.manifest.id.localeCompare(b.manifest.id))
			.map(
				({
					manifest,
					revision,
					active,
					buildError,
					activationError,
				}): LoadedPlugin => ({
					manifest,
					revision,
					active,
					...(buildError === undefined ? {} : { buildError }),
					...(activationError === undefined ? {} : { activationError }),
				}),
			),
		refused: [...refused.values()].sort((a, b) =>
			a.folder.localeCompare(b.folder),
		),
		watching,
		hostStopped: host.isStopped(),
	});

	const notify = () => {
		const snapshot = state();
		for (const listener of changeListeners) listener(snapshot);
	};

	const notifyManifests = () => {
		const manifests = currentManifests();
		for (const listener of manifestListeners) listener(manifests);
	};

	// One activation per plugin per host, kept while in flight or active.
	const activations = new Map<string, Promise<void>>();

	const host = createPluginHostSupervisor({
		requestHost,
		stopHost,
		write,
		onEvent,
		log,
		// Everything the host had activated went with it.
		onLost: () => {
			activations.clear();
			for (const entry of loaded.values()) entry.active = false;
			onLost();
			notify();
			activateStartup();
		},
	});

	const activate = (plugin: PluginManifest): Promise<void> => {
		const { main } = plugin;
		if (main === undefined) return Promise.resolve();
		let activation = activations.get(plugin.id);
		if (activation === undefined) {
			activation = (async () => {
				await host.client().request("plugin.activate", {
					id: plugin.id,
					main: join(dir, plugin.id, main),
					commands: plugin.contributes.commands.flatMap(
						({ id, panel, overlay }) =>
							panel === undefined && overlay === undefined ? [id] : [],
					),
					providers: plugin.contributes.providers.map(({ id }) => id),
				});
				const entry = loaded.get(plugin.id);
				if (entry !== undefined) {
					entry.active = true;
					delete entry.activationError;
					notify();
				}
				log.info(`plugin ${plugin.id} activated`);
			})();
			activations.set(plugin.id, activation);
			// The next use tries again.
			const started = activation;
			started.catch((error: unknown) => {
				if (activations.get(plugin.id) === started) {
					activations.delete(plugin.id);
				}
				const entry = loaded.get(plugin.id);
				if (entry !== undefined) {
					entry.active = false;
					entry.activationError = errorMessage(error);
					notify();
				}
			});
		}
		return activation;
	};

	const activateStartup = () => {
		for (const plugin of currentManifests()) {
			if (!plugin.activationEvents.includes("onStartup")) continue;
			activate(plugin).catch((error: unknown) =>
				log.error(`plugin ${plugin.id} failed to activate`, errorData(error)),
			);
		}
	};

	const recordFolderError = (
		folder: string,
		message: string,
		problems?: PluginProblems["problems"],
	) => {
		const existing = loaded.get(folder);
		if (existing !== undefined) {
			// Keep the previous working version running and show the error.
			existing.buildError = message;
		} else {
			refused.set(folder, {
				folder,
				problems: problems ?? [{ path: [], message }],
			});
		}
		log.warn(`plugin ${folder} reload failed`, { error: message });
		notify();
	};

	const handleWatchEvent = (event: PluginWatchEvent) => {
		switch (event.kind) {
			case "removed": {
				const hadRefused = refused.delete(event.folder);
				const removed = loaded.get(event.folder);
				if (removed !== undefined) {
					loaded.delete(event.folder);
					rebuildIndexes();
					notifyManifests();
					log.info(`plugin ${event.folder} removed`);
					if (removed.manifest.main !== undefined && host.isRunning()) {
						host.restart();
					} else {
						notify();
					}
				} else if (hadRefused) {
					notify();
				}
				return;
			}
			case "failed": {
				recordFolderError(event.folder, event.error);
				return;
			}
			case "manifest-invalid": {
				const others = currentManifests().filter(
					({ id }) => id !== event.folder,
				);
				const resolved = resolveSinglePlugin(
					readPluginFolder(dir, event.folder),
					others,
				);
				if ("problems" in resolved) {
					recordFolderError(
						event.folder,
						formatPluginProblems(resolved.problems),
						resolved.problems,
					);
				}
				return;
			}
			case "built": {
				const others = currentManifests().filter(
					({ id }) => id !== event.folder,
				);
				const resolved = resolveSinglePlugin(
					readPluginFolder(dir, event.folder),
					others,
				);
				if ("problems" in resolved) {
					recordFolderError(
						event.folder,
						formatPluginProblems(resolved.problems),
						resolved.problems,
					);
					return;
				}
				const next = resolved.manifest;
				if (!dev && next.devOnly) return;
				refused.delete(event.folder);
				const previous = loaded.get(next.id);
				if (previous === undefined) {
					loaded.set(next.id, {
						manifest: next,
						revision: 1,
						active: false,
					});
					rebuildIndexes();
					notifyManifests();
					log.info(`plugin ${next.id} loaded`);
					notify();
					if (next.activationEvents.includes("onStartup")) {
						activate(next).catch((error: unknown) =>
							log.error(
								`plugin ${next.id} failed to activate`,
								errorData(error),
							),
						);
					}
					return;
				}
				const diff = manifestChanges(previous.manifest, next);
				const hadError =
					previous.buildError !== undefined ||
					previous.activationError !== undefined;
				delete previous.buildError;
				delete previous.activationError;
				const backendChanged = event.backendChanged || diff.backendChanged;
				const uiChanged = event.uiChanged || diff.uiChanged;
				previous.manifest = next;
				if (uiChanged || diff.changed) previous.revision += 1;
				rebuildIndexes();
				if (diff.settingsChanged) notifyManifests();
				if (backendChanged) {
					log.info(`plugin ${next.id} backend changed; restarting plugin host`);
					if (
						host.isRunning() ||
						host.isStopped() ||
						next.activationEvents.includes("onStartup")
					) {
						host.restart();
					} else {
						notify();
					}
					return;
				}
				if (uiChanged || diff.changed || hadError || event.agentChanged) {
					log.info(`plugin ${next.id} reloaded`, {
						revision: previous.revision,
						uiChanged,
						agentChanged: event.agentChanged,
					});
					notify();
				}
				return;
			}
		}
	};

	if (dev && pluginWatcher !== undefined) {
		void import(pathToFileURL(pluginWatcher).href)
			.then((raw: unknown) => watcherModuleSchema.parse(raw))
			.then(({ startPluginWatcher }) =>
				startPluginWatcher({
					dir,
					onEvent: handleWatchEvent,
					onError: (error) =>
						log.error("plugin watcher error", errorData(error)),
				}),
			)
			.then((started) => {
				watcher = started;
				watching = true;
				log.info("watching plugins for hot reload", { dir });
				notify();
			})
			.catch((error: unknown) => {
				log.error("failed to start plugin watcher", errorData(error));
			});
	}

	// The plugin that contributes a provider, activated.
	const providing = async (provider: string) => {
		const owner = providers.get(provider);
		if (owner === undefined) {
			throw new Error(`No plugin contributes the provider ${provider}`);
		}
		await activate(owner);
		return owner;
	};

	activateStartup();

	return {
		get plugins(): PluginManifest[] {
			return currentManifests();
		},
		state,
		onChange(listener: (next: PluginsState) => void) {
			changeListeners.add(listener);
		},
		onManifestsChanged(
			listener: (manifests: readonly PluginManifest[]) => void,
		) {
			manifestListeners.add(listener);
		},
		attachHost: host.attach,
		shutdown() {
			void watcher?.close();
			watcher = undefined;
		},
		// A request from a plugin's UI to its backend.
		async call(id: string, method: string, params: unknown) {
			const plugin = loaded.get(id)?.manifest;
			if (plugin?.main === undefined) {
				throw new Error(`No plugin ${id} has a backend`);
			}
			await activate(plugin);
			return host.client().request("plugin.call", { id, method, params });
		},
		async providerStatus(provider: string) {
			await providing(provider);
			return host.client().request("provider.status", { provider });
		},
		// How the provider's agent takes the worktree's permission mode, if it
		// does.
		login: (provider: string) =>
			providers
				.get(provider)
				?.contributes.providers.find(({ id }) => id === provider)?.login,
		permissionModes(provider: string) {
			return providers
				.get(provider)
				?.contributes.providers.find(({ id }) => id === provider)
				?.permissionModes;
		},
		// The MCP servers and skills the provider's agent would load in the
		// folder.
		async discover(
			provider: string,
			folders: { cwd: string; repository: string },
		) {
			await providing(provider);
			return host
				.client()
				.request("provider.discover", { provider, ...folders });
		},
		// The command that starts a provider's agent in the folder, with what
		// yaa switches off.
		async launchAgent(
			provider: string,
			cwd: string,
			off: SwitchedOff,
		): Promise<AgentLaunch> {
			const owner = await providing(provider);
			const spawn = await host
				.client()
				.request("provider.spawn", { provider, cwd, off });
			const { args = [], env = {}, sessionMeta } = spawn;
			const meta = sessionMeta === undefined ? {} : { sessionMeta };
			if (spawn.run === "command") {
				return { command: spawn.command, args, env, ...meta };
			}
			if (owner.agent === undefined) {
				throw new Error(`Plugin ${owner.id} declares no agent module`);
			}
			return {
				...nodeLaunch(join(dir, owner.id, owner.agent), args, env),
				...meta,
			};
		},
		async runCommand(command: string) {
			const owner = owners.get(command);
			if (owner === undefined) {
				throw new Error(`No plugin contributes the command ${command}`);
			}
			await activate(owner);
			await host.client().request("command.run", { command });
		},
	};
};

export type PluginManager = ReturnType<typeof createPluginManager>;
