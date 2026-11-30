import { pluginFileUrl } from "@yaa/contracts/app-urls";
import { errorMessage } from "@yaa/contracts/errors";
import type { PluginManifest } from "@yaa/contracts/plugin-manifest";
import type { Worktree } from "@yaa/contracts/projects";
import type {
	OpenDocument,
	PanelSettings,
	PickSource,
} from "@yaa/plugin-api/ui";
import type { DockController, PanelKind } from "@yaa/ui/dock";
import {
	type Command,
	type Contribution,
	type ListViews,
	overlayLayer,
} from "../commands/index.ts";
import type { CoreConnection } from "../core-connection.ts";
import type { MountedOverlay } from "../overlays/index.ts";
import type { TerminalLinks } from "../terminals/index.ts";
import { createOverlayContext } from "./overlay-context.ts";
import PluginPanel from "./PluginPanel.svelte";
import { createPanelContext } from "./panel-context.ts";
import { createPanelHandlers } from "./panel-handlers.ts";
import type { PluginPanels } from "./plugin-panels.ts";
import { loadPluginUi, type PluginUiModule } from "./plugin-ui.ts";
import { createShownFiles } from "./shown-files.ts";
import { createViewWorktrees } from "./view-worktree.ts";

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
};

// The plugins core loaded, as the renderer uses them: their panel kinds and
// overlays, their commands and keys, and their UI modules, each loaded when
// one of its panels or overlays first renders (docs/spec/03-plugins.md).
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
	const manifests = client
		.request("plugins.list", {})
		.then(({ plugins }) => plugins);
	const providers = manifests.then((plugins) =>
		plugins.flatMap(({ contributes }) => contributes.providers),
	);
	// A panel that asks for them reports a failure.
	providers.catch(() => undefined);
	// Which plugin contributes each panel and overlay; filled once core has
	// answered, before any of theirs can render.
	const owners = new Map<string, PluginManifest>();
	const overlayOwners = new Map<string, PluginManifest>();
	manifests.then(
		(plugins) => {
			for (const plugin of plugins) {
				for (const panel of plugin.contributes.panels) {
					const { id, opensFiles, showsTerminals } = panel;
					owners.set(id, plugin);
					if (opensFiles) opener ??= id;
					if (showsTerminals) terminalPanel ??= id;
				}
				for (const { id } of plugin.contributes.overlays) {
					overlayOwners.set(id, plugin);
				}
			}
		},
		// `kinds` and the contributions report an unreachable core.
		() => undefined,
	);
	const modules = new Map<string, Promise<PluginUiModule>>();

	const moduleOf = (plugin: PluginManifest) => {
		let module = modules.get(plugin.id);
		if (module === undefined) {
			module = loadPluginUi(plugin);
			modules.set(plugin.id, module);
		}
		return module;
	};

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

	// The ids of the commands that run in the view.
	const declared = (
		{ contributes }: PluginManifest,
		view: "panel" | "overlay",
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

	// A view hears the settings before it renders.
	const load = <C>(
		plugin: PluginManifest,
		component: (module: PluginUiModule) => C,
	) => settings.loaded.then(async () => component(await moduleOf(plugin)));

	const panels: PluginPanels = {
		mount(kind, id, frame) {
			const plugin = owners.get(kind);
			if (plugin === undefined) {
				throw new Error(`No plugin contributes the panel ${kind}`);
			}
			const view = viewOptions(plugin, id);
			const { context, dispose } = createPanelContext({
				...view,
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
				declared: declared(plugin, "panel", kind),
			});
			const component = load(plugin, (module) => module.panel(kind));
			return { context, dispose, component };
		},
	};

	const mountOverlay = (
		overlay: string,
		id: string,
		close: () => void,
	): MountedOverlay => {
		const plugin = overlayOwners.get(overlay);
		const title = plugin?.contributes.overlays.find(
			(listed) => listed.id === overlay,
		)?.title;
		if (plugin === undefined || title === undefined) {
			throw new Error(`No plugin contributes the overlay ${overlay}`);
		}
		const commandIds = declared(plugin, "overlay", overlay);
		const { context, dispose } = createOverlayContext({
			...viewOptions(plugin, id),
			view: overlay,
			declared: commandIds,
			close,
		});
		return {
			title,
			context,
			component: load(plugin, (module) => module.overlay(overlay)),
			dispose() {
				viewCommands.drop(id, commandIds);
				dispose();
			},
		};
	};

	return {
		manifests,
		panels,
		mountOverlay,
		// The panel kinds plugins contribute, in plugin and manifest order.
		async kinds(): Promise<Map<string, PanelKind>> {
			return new Map(
				(await manifests).flatMap(({ id, contributes }) =>
					contributes.panels.map(
						(panel) =>
							[
								panel.id,
								{
									title: panel.title,
									category: panel.category,
									icon: pluginFileUrl(id, panel.icon),
									component: PluginPanel,
								},
							] as const,
					),
				),
			);
		},
		// A plugin's commands, which run in the plugin host or in one of its
		// panels or overlays, its keys and its groups of the leader menu.
		contributions({ id: plugin, contributes }: PluginManifest): Contribution {
			const file = (path: string) => pluginFileUrl(plugin, path);
			return {
				commands: contributes.commands.map(
					({ panel, overlay, reveal: reveals, icon, ...listed }): Command => {
						const shown =
							icon ?? contributes.panels.find(({ id }) => id === panel)?.icon;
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
