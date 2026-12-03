import type { PluginUi } from "@yaa/plugin-api/ui";
import ProjectJiraPanel from "./lib/ProjectJiraPanel.svelte";
import TicketPanel from "./lib/TicketPanel.svelte";

export const panels: PluginUi["panels"] = {
	"jira.ticket": TicketPanel,
};

export const projectPanels: PluginUi["projectPanels"] = {
	jira: ProjectJiraPanel,
};
