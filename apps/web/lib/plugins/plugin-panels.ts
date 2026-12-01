import type { PanelContext, PanelProps } from "@yaa/plugin-api/ui";
import type { PanelFrame } from "@yaa/ui/dock";
import type { Component } from "svelte";
import { createContext } from "svelte";

// The current state of a mounted plugin panel. `version` increments on each
// hot reload so the panel's error boundary resets and mounts the new version.
export type MountedPanelState =
	| { status: "loading"; version: number }
	| {
			status: "ready";
			version: number;
			context: PanelContext;
			component: Component<PanelProps>;
	  }
	| { status: "error"; version: number; message: string };

// One plugin panel as it opens: reactive state for its component and context,
// render error reporting, and cleanup when the panel closes.
export type MountedPanel = {
	readonly state: MountedPanelState;
	reportRenderError(error: unknown): void;
	dispose(): void;
};

// What a plugin panel needs from the app. App-wide, so it travels by context
// into every dock slot.
export type PluginPanels = {
	mount(kind: string, worktree: string, frame: PanelFrame): MountedPanel;
};

export const [getPluginPanels, setPluginPanels] = createContext<PluginPanels>();
