import type { PluginUi } from "@yaa/plugin-api/ui";
import Hello from "./lib/Hello.svelte";
import HelloCard from "./lib/HelloCard.svelte";

export const panels: PluginUi["panels"] = { hello: Hello };

export const workflowViews: PluginUi["workflowViews"] = {
	"hello.card": HelloCard,
};
