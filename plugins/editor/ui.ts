import type { PluginUi } from "@yaa/plugin-api/ui";
import EditorPanel from "./lib/EditorPanel.svelte";
import SearchOverlay from "./lib/SearchOverlay.svelte";

export const panels: PluginUi["panels"] = { editor: EditorPanel };
export const overlays: PluginUi["overlays"] = {
	"editor.search": SearchOverlay,
};
