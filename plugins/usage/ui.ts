import type { PluginUi } from "@yaa/plugin-api/ui";
import UsageChip from "./lib/UsageChip.svelte";

export const footerItems: PluginUi["footerItems"] = { usage: UsageChip };
