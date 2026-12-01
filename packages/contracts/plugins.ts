import * as z from "zod";
import { fileProblem } from "./file-problem.ts";
import { pluginManifest } from "./plugin-manifest.ts";

// A plugin folder that core refused to load, with every problem found in its
// manifest or contributions.
export const pluginProblems = z.object({
	// The folder's name, and its full path, which tells apart folders of one
	// name.
	folder: z.string(),
	path: z.string(),
	problems: z.array(fileProblem),
});

// One loaded plugin as core knows it: its manifest, its hot-reload revision,
// whether its backend is activated, and any error from its last reload or
// activation attempt (docs/spec/03-plugins.md).
export const loadedPlugin = z.object({
	manifest: pluginManifest,
	revision: z.number().int().nonnegative(),
	active: z.boolean(),
	buildError: z.string().optional(),
	activationError: z.string().optional(),
});

// The full plugin snapshot sent from core to the renderer on startup and after
// every hot reload, build failure, activation failure or host stop.
export const pluginsState = z.object({
	plugins: z.array(loadedPlugin),
	refused: z.array(pluginProblems),
	watching: z.boolean(),
	hostStopped: z.boolean(),
});

export type PluginProblems = z.infer<typeof pluginProblems>;
export type LoadedPlugin = z.infer<typeof loadedPlugin>;
export type PluginsState = z.infer<typeof pluginsState>;

// Outcome reported by the incremental plugin watcher for one folder.
export type PluginWatchEvent =
	| {
			kind: "built";
			folder: string;
			backendChanged: boolean;
			uiChanged: boolean;
			agentChanged: boolean;
	  }
	| {
			kind: "manifest-invalid";
			folder: string;
	  }
	| {
			kind: "failed";
			folder: string;
			error: string;
	  }
	| {
			kind: "removed";
			folder: string;
	  };

export type PluginWatcher = {
	// Builds the folder's plugin as it is now, reporting through `onEvent`
	// before it resolves. A folder that is not there reports nothing.
	rebuild(folder: string): Promise<void>;
	close(): Promise<void>;
};

// How a plugin's UI fared in the window: `error` says why it failed to load
// or render.
const uiReport = z.object({ error: z.string().optional() });
export type PluginUiReport = z.infer<typeof uiReport>;

// What came of building and loading one plugin folder. `ui` is undefined
// while the window has not loaded this version of the UI.
export type PluginCheck = { path: string } & (
	| { state: "missing" }
	| { state: "refused"; problems: PluginProblems["problems"] }
	| {
			state: "loaded";
			revision: number;
			buildError?: string;
			activationError?: string;
			ui?: PluginUiReport;
	  }
);

export type StartPluginWatcher = (options: {
	// The folder of plugins, one folder per plugin.
	dir: string;
	// Where a plugin's imports are looked up when its own folders have no
	// package of that name.
	modulesDir: string;
	// Builds every plugin once at start, for sources that nothing else builds.
	buildAtStart: boolean;
	onEvent(event: PluginWatchEvent): void;
	onError(error: unknown): void;
}) => Promise<PluginWatcher>;
