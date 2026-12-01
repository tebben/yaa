import type { PluginConnector } from "@yaa/contracts/plugin-manifest";
import type { Worktree } from "@yaa/contracts/projects";
import type {
	OpenDocument,
	PanelSettings,
	ViewContext,
} from "@yaa/plugin-api/ui";
import type { ListViews } from "../commands/index.ts";
import type { CoreConnection } from "../core-connection.ts";
import type { PanelHandlers } from "./panel-handlers.ts";
import {
	createPluginBackend,
	createPluginSettings,
	createTracking,
} from "./plugin-backend.ts";
import { createViewConnectors } from "./view-connectors.ts";
import type { ViewWorktrees } from "./view-worktree.ts";

export type ViewContextOptions = {
	core: CoreConnection;
	settings: PanelSettings;
	connectors: () => Promise<readonly PluginConnector[]>;
	// What views registered for their commands.
	commands: PanelHandlers<void>;
	keysFor(command: string): readonly string[];
	openDocument(document: OpenDocument): void;
	lists: ListViews;
	worktrees: ViewWorktrees;
	// The panel kind or overlay id of this view.
	view: string;
	plugin: string;
	// The commands the plugin contributes to this view.
	declared: ReadonlySet<string>;
	worktree: Worktree;
};

// The part of a view's context that every view has. `track` takes what else
// the view registers, and `dispose` undoes all of it.
export const createViewContext = ({
	core,
	settings,
	connectors,
	commands,
	keysFor,
	openDocument,
	lists,
	worktrees,
	view,
	plugin,
	declared,
	worktree,
}: ViewContextOptions) => {
	const { client } = core;
	const { track, dispose } = createTracking();

	const context: ViewContext = {
		...worktrees({ plugin, worktree: worktree.id, track }),
		worktree,
		backend: createPluginBackend(client, plugin, track),
		commands: {
			keysFor,
			register(command, handler) {
				if (!declared.has(command)) {
					throw new Error(
						`Plugin ${plugin} registered ${command}, which its manifest does not contribute to this view`,
					);
				}
				return track(commands.register(worktree.id, command, handler));
			},
		},
		openDocument,
		list: (navigation) => track(lists.register(worktree.id, view, navigation)),
		settings: createPluginSettings(settings, plugin, track),
		connectors: createViewConnectors({ core, connectors, track }),
	};

	return { context, track, dispose };
};
