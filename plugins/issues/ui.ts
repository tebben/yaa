import type { PluginUi } from "@yaa/plugin-api/ui";
import IssueChip from "./lib/IssueChip.svelte";
import IssuePanel from "./lib/IssuePanel.svelte";
import ProjectIssuesPanel from "./lib/ProjectIssuesPanel.svelte";

export const panels: PluginUi["panels"] = {
	"issues.issue": IssuePanel,
};

export const projectPanels: PluginUi["projectPanels"] = {
	issues: ProjectIssuesPanel,
};

export const footerItems: PluginUi["footerItems"] = {
	"issues.issue": IssueChip,
};
