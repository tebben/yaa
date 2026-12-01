import type { PluginUi } from "@yaa/plugin-api/ui";
import ProjectRequestsPanel from "./lib/ProjectRequestsPanel.svelte";
import PullRequestPanel from "./lib/PullRequestPanel.svelte";
import RequestChip from "./lib/RequestChip.svelte";

export const panels: PluginUi["panels"] = {
	"pull-requests.request": PullRequestPanel,
};

export const projectPanels: PluginUi["projectPanels"] = {
	"pull-requests": ProjectRequestsPanel,
};

export const footerItems: PluginUi["footerItems"] = {
	"pull-requests.request": RequestChip,
};
