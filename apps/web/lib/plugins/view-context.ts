import type { Worktree } from "@yaa/contracts/projects";
import {
	type Disposable,
	eventSchema,
	ProtocolError,
	resultSchema,
	safeParse,
} from "@yaa/contracts/protocol";
import type {
	OpenDocument,
	PanelSettings,
	ViewContext,
} from "@yaa/plugin-api/ui";
import type { ListViews } from "../commands/index.ts";
import type { CoreConnection } from "../core-connection.ts";
import type { PanelHandlers } from "./panel-handlers.ts";
import type { ViewWorktrees } from "./view-worktree.ts";

export type ViewContextOptions = {
	core: CoreConnection;
	settings: PanelSettings;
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
	core: { client },
	settings,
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
	const registered = new Set<Disposable>();
	const track = (disposable: Disposable): Disposable => {
		registered.add(disposable);
		return {
			dispose() {
				if (registered.delete(disposable)) disposable.dispose();
			},
		};
	};

	const context: ViewContext = {
		...worktrees({ plugin, worktree: worktree.id, track }),
		worktree,
		backend: (protocol) => ({
			async request(method, params) {
				const reply = await client.request("plugins.call", {
					plugin,
					method,
					params,
				});
				const parsed = safeParse(resultSchema(protocol, method), reply.result);
				if (parsed.success) return parsed.data;
				throw new ProtocolError(
					"invalid_result",
					`Invalid result for ${method}: ${parsed.error.message}`,
				);
			},
			subscribe(event, listener) {
				const schema = eventSchema(protocol, event);
				return track(
					client.subscribe("plugins.event", (sent) => {
						if (sent.plugin !== plugin || sent.event !== event) return;
						const parsed = safeParse(schema, sent.payload);
						// The plugin is both ends: a bad payload is its bug.
						if (!parsed.success) throw parsed.error;
						listener(parsed.data);
					}),
				);
			},
			onRestart: (listener) =>
				track(client.subscribe("plugins.reset", () => listener())),
		}),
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
		settings: {
			watch: (listener) => track(settings.watch(listener)),
			set(key, value) {
				if (!key.startsWith(`${plugin}.`)) {
					throw new Error(`Plugin ${plugin} cannot write the setting ${key}`);
				}
				settings.set(key, value);
			},
		},
	};

	return {
		context,
		track,
		dispose() {
			for (const disposable of registered) disposable.dispose();
			registered.clear();
		},
	};
};
