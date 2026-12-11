import { pluginFileUrl } from "@yaa/contracts/app-urls";
import { errorMessage } from "@yaa/contracts/errors";
import type { PluginManifest } from "@yaa/contracts/plugin-manifest";
import type { DockController } from "@yaa/ui/dock";
import {
	type Command,
	type Contribution,
	overlayLayer,
} from "../commands/index.ts";
import type { CoreConnection } from "../core-connection.ts";
import type { PanelHandlers } from "./panel-handlers.ts";
import { overviewScope } from "./project-panel-context.ts";
import { sceneScope } from "./scene-context.ts";
import { SECTION_SCOPE } from "./section-context.ts";

type ContributionsOptions = {
	client: CoreConnection["client"];
	report(message: string, key?: string): void;
	clear(key: string): void;
	revision(plugin: string): number | undefined;
	// Where the views that handle a command registered it.
	viewCommands: PanelHandlers<void>;
	openWorktree(): string | undefined;
	dock(worktree: string): DockController | undefined;
	reveal(worktree: string, kind: string, takeOver: boolean): void;
	openOverview(): string | undefined;
	overviewDock(project: string): DockController | undefined;
	overlays: {
		openId(): string | undefined;
		onScreen(): string | undefined;
		show(overlay: string): void;
	};
	sections: { activeId(): string; show(id: string): void };
	scenes: { isOpen(id: string): boolean; show(id: string): void };
};

// A plugin's commands, which run in the plugin host or in one of its panels,
// overlays, sections or scenes, its keys and its groups of the leader menu
// (docs/spec/03-plugins.md). A command of a view is enabled only where a view
// that handles it is open, or where it can reveal one.
export const createContributions =
	({
		client,
		report,
		clear,
		revision,
		viewCommands,
		openWorktree,
		dock,
		reveal,
		openOverview,
		overviewDock,
		overlays,
		sections,
		scenes,
	}: ContributionsOptions) =>
	({ id: plugin, contributes }: PluginManifest): Contribution => {
		const file = (path: string) =>
			pluginFileUrl(plugin, path, revision(plugin));
		return {
			commands: contributes.commands.map(
				({
					panel,
					overlay,
					section,
					scene,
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
							const there = reveals || viewCommands.handles(shown, command.id);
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
					if (scene !== undefined) {
						const scope = sceneScope(scene);
						const there = () =>
							reveals ||
							(scenes.isOpen(scene) && viewCommands.handles(scope, command.id));
						return {
							...command,
							enabled: there,
							run: () => {
								if (!there()) return;
								if (reveals) scenes.show(scene);
								viewCommands.deliver(scope, command.id);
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
	};
