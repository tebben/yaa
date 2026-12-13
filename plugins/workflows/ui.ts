// Svelte Flow's own styles, themed by the editor's canvas.
import "@xyflow/svelte/dist/style.css";
import type { PluginUi } from "@yaa/plugin-api/ui";
import BoardPanel from "./lib/BoardPanel.svelte";
import RunPanel from "./lib/RunPanel.svelte";
import WorkflowsSection from "./lib/WorkflowsSection.svelte";

export const sections: PluginUi["sections"] = {
	workflows: WorkflowsSection,
};

export const projectPanels: PluginUi["projectPanels"] = {
	workflows: BoardPanel,
};

export const panels: PluginUi["panels"] = {
	"workflows.run": RunPanel,
};
