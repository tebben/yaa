import type { PluginUi } from "@yaa/plugin-api/ui";
import ReviewPanel from "./lib/ReviewPanel.svelte";

export const panels: PluginUi["panels"] = { review: ReviewPanel };
