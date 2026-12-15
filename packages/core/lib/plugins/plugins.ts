import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { errorMessage } from "@yaa/contracts/errors";
import type { KbPluginEvent } from "@yaa/contracts/kb";
import { errorData, type Logger, type LogRecord } from "@yaa/contracts/log";
import type {
	PluginCoreProtocol,
	PluginEvent,
	PluginHostProtocol,
} from "@yaa/contracts/plugin-host-protocol";
import {
	type PluginManifest,
	runsInBackend,
} from "@yaa/contracts/plugin-manifest";
import type {
	LoadedPlugin,
	PluginCheck,
	PluginProblems,
	PluginsState,
	PluginUiReport,
	PluginWatchEvent,
	PluginWatcher,
} from "@yaa/contracts/plugins";
import type { PluginBuild } from "@yaa/contracts/process-control";
import type { ParamsIn } from "@yaa/contracts/protocol";
import type { SwitchedOff } from "@yaa/contracts/providers";
import type { Caller, Handlers } from "@yaa/contracts/server";
import { tokenReport } from "@yaa/contracts/usage-protocol";
import type { WorkflowCatalog } from "@yaa/contracts/workflow";
import {
	type AgentLaunch,
	type NodeLaunch,
	nodeLaunch,
} from "../agents/agent-launch.ts";
import { loadWatcher } from "./load-watcher.ts";
import { createPluginHostSupervisor } from "./plugin-host-supervisor.ts";
import { readPluginFolder, readPluginFolders } from "./read-plugin-folders.ts";
import {
	formatPluginProblems,
	manifestChanges,
	resolvePlugins,
	resolveSinglePlugin,
} from "./resolve-plugins.ts";

// A folder of plugins, one folder per plugin.
export type PluginRoot = {
	dir: string;
	// Whether a change to a plugin's sources rebuilds and reloads it.
	watch: boolean;
	// Whether the watcher builds each plugin at start, for sources that
	// nothing else builds.
	buildAtStart: boolean;
};

export type PluginManagerOptions = {
	// Where plugins are read from. Of two plugins that claim the same id,
	// command, panel or provider, the one in the earlier folder wins.
	roots: readonly PluginRoot[];
	// Whether the plugins for dev mode only are loaded.
	dev: boolean;
	build: PluginBuild;
	log: Logger;
	// Asks main to fork or stop a plugin host; a fork's port comes back with
	// its id.
	requestHost(id: number): void;
	stopHost(): void;
	// The host's log lines.
	write(record: LogRecord): void;
	// An event a plugin's backend sends its UI.
	onEvent(event: PluginEvent): void;
	// Handles requests from the plugin host back into core.
	coreHandlers: Handlers<PluginCoreProtocol, [Caller]>;
	// The host went away, with everything its plugins held.
	onLost(): void;
};

type ManagedPlugin = {
	// The plugin's folder.
	path: string;
	manifest: PluginManifest;
	revision: number;
	active: boolean;
	buildError?: string;
	activationError?: string;
	// How the window got on with this version's UI, once it has loaded it.
	ui?: PluginUiReport;
};

// How long a check waits for the window to load a UI it had loaded before.
const UI_REPORT_MS = 3000;

// The SSH host a provider request is about, left out for this machine.
const hostParam = (host: string | undefined) =>
	host === undefined ? {} : { host };

// The plugin manager (docs/spec/03-plugins.md): reads the plugin folders at
// start, activates backend modules in the host on demand, and watches the
// folders it is told to, to hot-reload UI modules and restart the host on
// backend changes (docs/decisions/0049-plugin-reload-restarts-the-host.md).
export const createPluginManager = ({
	roots,
	dev,
	build,
	log,
	requestHost,
	stopHost,
	write,
	onEvent,
	coreHandlers,
	onLost,
}: PluginManagerOptions) => {
	const { plugins: found, refused: initialRefused } = resolvePlugins(
		roots.flatMap(({ dir }) => readPluginFolders(dir)),
	);
	const initial = found.filter(({ manifest: { devOnly } }) => dev || !devOnly);
	for (const { folder, path, problems } of initialRefused) {
		log.warn(`plugin ${folder} was not loaded`, { path, problems });
	}
	log.info("plugins loaded", {
		plugins: initial.map(({ manifest }) => manifest.id),
	});

	const loaded = new Map<string, ManagedPlugin>(
		initial.map(({ path, manifest }) => [
			manifest.id,
			{ path, manifest, revision: 0, active: false },
		]),
	);
	// By the folder's path.
	const refused = new Map<string, PluginProblems>(
		initialRefused.map((entry) => [entry.path, entry]),
	);
	let watching = false;
	let closed = false;
	// By the folder of plugins watched, once all of them are.
	const watchers = new Map<string, PluginWatcher>();
	// Checks waiting for the window to say how a plugin's UI went.
	const uiWaiting = new Map<string, Set<() => void>>();

	const owners = new Map<string, PluginManifest>();
	const providers = new Map<string, PluginManifest>();
	const connectors = new Map<string, PluginManifest>();
	// By the id of a knowledge base extractor, OCR engine or source.
	const kbContributors = new Map<string, PluginManifest>();
	// By the id of a workflow step type.
	const stepOwners = new Map<string, PluginManifest>();
	const changeListeners = new Set<(state: PluginsState) => void>();
	const manifestListeners = new Set<
		(plugins: readonly PluginManifest[]) => void
	>();

	const currentManifests = (): PluginManifest[] =>
		[...loaded.values()]
			.sort((a, b) => a.manifest.id.localeCompare(b.manifest.id))
			.map(({ manifest }) => manifest);

	// A loaded plugin's folder.
	const folderOf = (id: string) => {
		const entry = loaded.get(id);
		if (entry === undefined) throw new Error(`No plugin ${id}`);
		return entry.path;
	};

	const rebuildIndexes = () => {
		owners.clear();
		providers.clear();
		connectors.clear();
		kbContributors.clear();
		stepOwners.clear();
		for (const plugin of currentManifests()) {
			for (const { id } of plugin.contributes.workflowSteps) {
				stepOwners.set(id, plugin);
			}
			const { kbExtractors, kbOcrEngines, kbSources } = plugin.contributes;
			for (const { id } of [...kbExtractors, ...kbOcrEngines, ...kbSources]) {
				kbContributors.set(id, plugin);
			}
			for (const command of plugin.contributes.commands) {
				if (runsInBackend(command)) owners.set(command.id, plugin);
			}
			for (const { id } of plugin.contributes.providers) {
				providers.set(id, plugin);
			}
			for (const { id } of plugin.contributes.connectors) {
				connectors.set(id, plugin);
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
		coreHandlers,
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
					main: join(folderOf(plugin.id), main),
					commands: plugin.contributes.commands
						.filter(runsInBackend)
						.map(({ id }) => id),
					providers: plugin.contributes.providers.map(({ id }) => id),
					connectors: plugin.contributes.connectors.map(({ id }) => id),
					kbExtractors: plugin.contributes.kbExtractors.map(({ id }) => id),
					kbOcrEngines: plugin.contributes.kbOcrEngines.map(({ id }) => id),
					kbSources: plugin.contributes.kbSources.map(({ id }) => id),
					workflowSteps: plugin.contributes.workflowSteps.map(({ id }) => id),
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
			// The next use tries again. One on a host that went since says
			// nothing about the plugin.
			const started = activation;
			started.catch((error: unknown) => {
				if (activations.get(plugin.id) !== started) return;
				activations.delete(plugin.id);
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

	// The plugin loaded from that folder, not one of the same name elsewhere.
	const loadedFrom = (path: string, id: string) => {
		const entry = loaded.get(id);
		return entry?.path === path ? entry : undefined;
	};

	const recordFolderError = (
		dir: string,
		folder: string,
		message: string,
		problems?: PluginProblems["problems"],
	) => {
		const path = join(dir, folder);
		const existing = loadedFrom(path, folder);
		if (existing !== undefined) {
			// Keep the previous working version running and show the error.
			existing.buildError = message;
		} else {
			refused.set(path, {
				folder,
				path,
				problems: problems ?? [{ path: [], message }],
			});
		}
		log.warn(`plugin ${folder} reload failed`, { path, error: message });
		notify();
	};

	// A folder's manifest as it is now, checked against every other plugin.
	const resolveFolder = (dir: string, folder: string) =>
		resolveSinglePlugin(
			readPluginFolder(dir, folder),
			[...loaded.values()]
				.filter(({ path }) => path !== join(dir, folder))
				.map(({ manifest }) => manifest),
		);

	// What the watcher of the folder of plugins `dir` found.
	const handleWatchEvent = (dir: string, event: PluginWatchEvent) => {
		const path = join(dir, event.folder);
		switch (event.kind) {
			case "removed": {
				const hadRefused = refused.delete(path);
				const removed = loadedFrom(path, event.folder);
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
				recordFolderError(dir, event.folder, event.error);
				return;
			}
			case "manifest-invalid": {
				const resolved = resolveFolder(dir, event.folder);
				if ("problems" in resolved) {
					recordFolderError(
						dir,
						event.folder,
						formatPluginProblems(resolved.problems),
						resolved.problems,
					);
				}
				return;
			}
			case "built": {
				const resolved = resolveFolder(dir, event.folder);
				if ("problems" in resolved) {
					recordFolderError(
						dir,
						event.folder,
						formatPluginProblems(resolved.problems),
						resolved.problems,
					);
					return;
				}
				const next = resolved.manifest;
				if (!dev && next.devOnly) return;
				refused.delete(path);
				const previous = loaded.get(next.id);
				if (previous === undefined) {
					loaded.set(next.id, {
						path,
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
				if (uiChanged || diff.changed) {
					previous.revision += 1;
					delete previous.ui;
				}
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

	const startWatching = async () => {
		const watched = roots.filter(({ watch }) => watch);
		if (watched.length === 0) return;
		const { startPluginWatcher } = await loadWatcher(build);
		await Promise.all(
			watched.map(async ({ dir, buildAtStart }) => {
				const watcher = await startPluginWatcher({
					dir,
					modulesDir: build.modulesDir,
					buildAtStart,
					onEvent: (event) => handleWatchEvent(dir, event),
					onError: (error) =>
						log.error("plugin watcher error", errorData(error)),
				});
				if (closed) await watcher.close();
				else watchers.set(dir, watcher);
				log.info("watching plugins", { dir });
			}),
		);
		watching = true;
		notify();
	};
	const watchingStarted = startWatching();
	watchingStarted.catch((error: unknown) => {
		log.error("failed to start the plugin watcher", errorData(error));
	});

	const nextUiReport = (id: string) =>
		new Promise<void>((resolve) => {
			const waiting = uiWaiting.get(id) ?? new Set();
			uiWaiting.set(id, waiting);
			const done = () => {
				clearTimeout(timeout);
				waiting.delete(done);
				resolve();
			};
			const timeout = setTimeout(done, UI_REPORT_MS);
			waiting.add(done);
		});

	// The plugin that contributes a provider, activated.
	const providing = async (provider: string) => {
		const owner = providers.get(provider);
		if (owner === undefined) {
			throw new Error(`No plugin contributes the provider ${provider}`);
		}
		await activate(owner);
		return owner;
	};

	// The plugin that contributes a connector, activated.
	const connecting = async (connector: string) => {
		const owner = connectors.get(connector);
		if (owner === undefined) {
			throw new Error(`No plugin contributes the connector ${connector}`);
		}
		await activate(owner);
		return owner;
	};

	// The plugin that contributes a knowledge base extractor, OCR engine or
	// source, activated.
	const contributing = async (id: string) => {
		const owner = kbContributors.get(id);
		if (owner === undefined) {
			throw new Error(`No plugin contributes ${id} to the knowledge base`);
		}
		await activate(owner);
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
			closed = true;
			for (const watcher of watchers.values()) void watcher.close();
			watchers.clear();
		},
		reportUi(id: string, report: PluginUiReport) {
			const entry = loaded.get(id);
			if (entry === undefined) return;
			entry.ui = report;
			if (report.error !== undefined) {
				log.warn(`plugin ${id} UI failed`, { error: report.error });
			}
			for (const done of uiWaiting.get(id) ?? []) done();
		},
		// Builds the plugin in a watched folder of plugins as it is now, loads
		// it and activates its backend, and says what came of it.
		async check(dir: string, id: string): Promise<PluginCheck> {
			await watchingStarted;
			const watcher = watchers.get(dir);
			if (watcher === undefined) throw new Error(`${dir} is not watched`);
			const path = join(dir, id);
			const shown = loadedFrom(path, id)?.ui !== undefined;
			await watcher.rebuild(id);
			const entry = loadedFrom(path, id);
			if (entry === undefined) {
				const problems = refused.get(path)?.problems;
				return problems === undefined
					? { path, state: "missing" }
					: { path, state: "refused", problems };
			}
			if (entry.buildError === undefined) {
				// A failure is on the entry, for the report.
				await activate(entry.manifest).catch(() => undefined);
				// A window that showed the version before loads this one at once.
				if (shown && entry.ui === undefined) await nextUiReport(id);
			}
			const { revision, buildError, activationError, ui } = entry;
			return {
				path,
				state: "loaded",
				revision,
				...(buildError === undefined ? {} : { buildError }),
				...(activationError === undefined ? {} : { activationError }),
				...(ui === undefined ? {} : { ui }),
			};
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
		// Whether a chat can start with the provider on this machine, or on
		// the SSH host `on`.
		async providerStatus(provider: string, on?: string) {
			await providing(provider);
			return host
				.client()
				.request("provider.status", { provider, ...hostParam(on) });
		},
		connectorDef: (connector: string) =>
			connectors
				.get(connector)
				?.contributes.connectors.find(({ id }) => id === connector),
		connectorDefs: () =>
			[...connectors.entries()].flatMap(([connector, plugin]) =>
				plugin.contributes.connectors.filter(({ id }) => id === connector),
			),
		async connectorStatus(connector: string) {
			await connecting(connector);
			return host.client().request("connector.status", { connector });
		},
		async connectorSignIn(connector: string, values: Record<string, string>) {
			await connecting(connector);
			return host.client().request("connector.signIn", { connector, values });
		},
		async connectorSignOut(connector: string) {
			await connecting(connector);
			return host.client().request("connector.signOut", { connector });
		},
		async connectorCall(connector: string, method: string, params: unknown) {
			await connecting(connector);
			return host
				.client()
				.request("connector.call", { connector, method, params });
		},
		// How the provider's agent takes the worktree's permission mode, if it
		// does.
		login: (provider: string) =>
			providers
				.get(provider)
				?.contributes.providers.find(({ id }) => id === provider)?.login,
		// How the provider's agent is updated, if its plugin says.
		update: (provider: string) =>
			providers
				.get(provider)
				?.contributes.providers.find(({ id }) => id === provider)?.update,
		// How the provider's agent reports its tokens.
		tokenReport(provider: string) {
			return (
				providers
					.get(provider)
					?.contributes.providers.find(({ id }) => id === provider)
					?.tokenReport ?? tokenReport.parse({})
			);
		},
		permissionModes(provider: string) {
			return providers
				.get(provider)
				?.contributes.providers.find(({ id }) => id === provider)
				?.permissionModes;
		},
		// The MCP servers and skills the provider's agent would load in the
		// folder, which is on this machine or on the SSH host `on`.
		async discover(
			provider: string,
			folders: { cwd: string; repository: string },
			on?: string,
		) {
			await providing(provider);
			return host.client().request("provider.discover", {
				provider,
				...folders,
				...hostParam(on),
			});
		},
		// How much of the subscription limits of the provider's agent, on this
		// machine or on the SSH host `on`, is used; null when the agent is not
		// installed or not on a subscription. Only for a provider that declares
		// `quota`.
		async quota(provider: string, on?: string) {
			await providing(provider);
			return host
				.client()
				.request("provider.quota", { provider, ...hostParam(on) });
		},
		// What the requests of the provider's agent session, which ended after
		// `after` and up to `until`, used according to the agent's own record;
		// undefined when the provider declares no `usage-log`.
		async usageLog(
			provider: string,
			request: { session: string; after: number; until: number },
			on?: string,
		) {
			const declared = providers
				.get(provider)
				?.contributes.providers.find(({ id }) => id === provider);
			if (declared?.capabilities.includes("usage-log") !== true) {
				return undefined;
			}
			await providing(provider);
			return host.client().request("provider.usageLog", {
				provider,
				...request,
				...hostParam(on),
			});
		},
		// The command that starts a provider's agent in the folder, with what
		// yaa switches off. `on` is the SSH host the folder is on, with how a
		// script of this machine is run there; without it the agent runs here.
		async launchAgent(
			provider: string,
			cwd: string,
			off: SwitchedOff,
			on?: { host: string; nodeLaunch: NodeLaunch },
		): Promise<AgentLaunch> {
			const owner = await providing(provider);
			const spawn = await host.client().request("provider.spawn", {
				provider,
				cwd,
				off,
				...hostParam(on?.host),
			});
			const { args = [], env = {}, sessionMeta } = spawn;
			const meta = sessionMeta === undefined ? {} : { sessionMeta };
			if (spawn.run === "command") {
				return { command: spawn.command, args, env, ...meta };
			}
			if (owner.agent === undefined) {
				throw new Error(`Plugin ${owner.id} declares no agent module`);
			}
			const run = on?.nodeLaunch ?? nodeLaunch;
			return {
				...(await run(join(folderOf(owner.id), owner.agent), args, env)),
				...meta,
			};
		},
		// Reads a file with a plugin's extractor, its bytes in base64.
		async kbExtract(extractor: string, name: string, base64: string) {
			await contributing(extractor);
			return host.client().request("kb.extract", { extractor, name, base64 });
		},
		// Reads a scanned page, a PNG in base64, with a plugin's OCR engine.
		async kbOcr(engine: string, png: string) {
			await contributing(engine);
			return host.client().request("kb.ocr", { engine, png });
		},
		async kbFetch(source: string, cursor: string | null) {
			await contributing(source);
			return host.client().request("kb.source.fetch", { source, cursor });
		},
		// Tells a plugin that watches the knowledge base what happened.
		kbEvent(plugin: string, event: KbPluginEvent) {
			return host.client().request("kb.event", { plugin, event });
		},
		// What the loaded plugins add to workflows.
		workflowCatalog: (): WorkflowCatalog => {
			const all = currentManifests();
			return {
				steps: all.flatMap(({ id, contributes }) =>
					contributes.workflowSteps.map((step) => ({ ...step, plugin: id })),
				),
				events: all.flatMap(({ id, contributes }) =>
					contributes.workflowEvents.map((event) => ({ ...event, plugin: id })),
				),
				views: all.flatMap(({ id, contributes }) =>
					contributes.workflowViews.map((view) => ({ ...view, plugin: id })),
				),
			};
		},
		// The workflow files the plugins offer as templates, as their files
		// hold them; a file that cannot be read is skipped with a warning.
		async workflowTemplates(): Promise<{ plugin: string; data: unknown }[]> {
			const read = await Promise.all(
				currentManifests().flatMap(({ id, contributes }) =>
					contributes.workflowTemplates.map(async (path) => {
						try {
							const text = await readFile(join(folderOf(id), path), "utf8");
							return [{ plugin: id, data: JSON.parse(text) }];
						} catch (error) {
							log.warn(`plugin ${id} template ${path} is unreadable`, {
								error: errorMessage(error),
							});
							return [];
						}
					}),
				),
			);
			return read.flat();
		},
		// The theme files the plugins contribute, with their text, or why it
		// cannot be read.
		themeFiles: (): Promise<
			({ plugin: string; path: string; file: string } & (
				| { text: string }
				| { unreadable: string }
			))[]
		> =>
			Promise.all(
				currentManifests().flatMap(({ id, contributes }) =>
					contributes.themes.map(async (path) => {
						const file = join(folderOf(id), path);
						try {
							return {
								plugin: id,
								path,
								file,
								text: await readFile(file, "utf8"),
							};
						} catch (error) {
							return {
								plugin: id,
								path,
								file,
								unreadable: errorMessage(error),
							};
						}
					}),
				),
			),
		// Runs a step of a plugin's step type in the plugin host.
		async runWorkflowStep(
			params: ParamsIn<PluginHostProtocol, "workflow.step.run">,
		) {
			const owner = stepOwners.get(params.step);
			if (owner === undefined) {
				throw new Error(`No plugin contributes the step type ${params.step}`);
			}
			await activate(owner);
			return host.client().request("workflow.step.run", params);
		},
		cancelWorkflowStep(call: string) {
			return host.client().request("workflow.step.cancel", { call });
		},
		// Whether the plugin's manifest declares the event.
		publishes: (plugin: string, name: string) =>
			loaded
				.get(plugin)
				?.manifest.contributes.workflowEvents.some(
					(event) => event.name === name,
				) === true,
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
