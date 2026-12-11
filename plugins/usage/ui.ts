import type { PluginUi } from "@yaa/plugin-api/ui";
import LimitsChip from "./lib/LimitsChip.svelte";
import UsageChip from "./lib/UsageChip.svelte";
import UsagePanel from "./lib/UsagePanel.svelte";
import WorktreesPanel from "./lib/WorktreesPanel.svelte";

export const projectPanels: PluginUi["projectPanels"] = {
	"usage.worktrees": WorktreesPanel,
	usage: UsagePanel,
};

export const footerItems: PluginUi["footerItems"] = {
	usage: UsageChip,
	"usage.limits": LimitsChip,
};
