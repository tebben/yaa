import type { PluginUi } from "@yaa/plugin-api/ui";
import Mascot from "./lib/Mascot.svelte";

export const scenes: PluginUi["scenes"] = {
	mascot: Mascot,
};
