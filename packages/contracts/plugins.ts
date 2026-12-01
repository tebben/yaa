import * as z from "zod";
import { fileProblem } from "./file-problem.ts";
import { pluginManifest } from "./plugin-manifest.ts";

// A plugin folder that core refused to load, with every problem found in its
// manifest or contributions.
export const pluginProblems = z.object({
	folder: z.string(),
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

// Outcome reported by the dev-mode incremental plugin watcher for one folder.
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
	close(): Promise<void>;
};

export type StartPluginWatcher = (options: {
	dir: string;
	onEvent(event: PluginWatchEvent): void;
	onError(error: unknown): void;
}) => Promise<PluginWatcher>;
