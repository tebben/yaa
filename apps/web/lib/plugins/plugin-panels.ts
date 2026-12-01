import type {
	PanelContext,
	PanelProps,
	ProjectPanelContext,
	ProjectPanelProps,
} from "@yaa/plugin-api/ui";
import type { PanelFrame } from "@yaa/ui/dock";
import { createContext } from "svelte";
import type { MountedView } from "../mounted-view.ts";

// What a plugin panel needs from the app. App-wide, so it travels by context
// into every dock slot.
export type PluginPanels = {
	mount(
		kind: string,
		worktree: string,
		frame: PanelFrame,
	): MountedView<PanelContext, PanelProps>;
	mountProject(
		kind: string,
		project: string,
		frame: PanelFrame,
	): MountedView<ProjectPanelContext, ProjectPanelProps>;
};

export const [getPluginPanels, setPluginPanels] = createContext<PluginPanels>();
