import type { PluginUi } from "@yaa/plugin-api/ui";
import KnowledgeSection from "./lib/KnowledgeSection.svelte";

export const sections: PluginUi["sections"] = {
	knowledge: KnowledgeSection,
};
