import { createContext } from "svelte";
import type { PluginsController } from "./plugins.svelte.ts";

// App-wide plugin manager state for the Plugins panel.
export const [getPluginManager, setPluginManager] =
	createContext<PluginsController>();
