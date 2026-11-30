import type { PluginUi } from "@yaa/plugin-api/ui";
import GitPanel from "./lib/GitPanel.svelte";
import GraphPanel from "./lib/GraphPanel.svelte";

export const panels: PluginUi["panels"] = {
	git: GitPanel,
	"git.graph": GraphPanel,
};
