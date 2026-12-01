import type { PluginUi } from "@yaa/plugin-api/ui";
import GitPanel from "./lib/GitPanel.svelte";
import GraphPanel from "./lib/GraphPanel.svelte";
import ProjectGraphPanel from "./lib/ProjectGraphPanel.svelte";

export const panels: PluginUi["panels"] = {
	git: GitPanel,
	"git.graph": GraphPanel,
};

export const projectPanels: PluginUi["projectPanels"] = {
	"git.graph": ProjectGraphPanel,
};
