import { pathToFileURL } from "node:url";
import type { StartPluginWatcher } from "@yaa/contracts/plugins";
import type { PluginBuild } from "@yaa/contracts/process-control";
import * as z from "zod";

const watcherModule = z.object({
	startPluginWatcher: z.custom<StartPluginWatcher>(
		(value) => typeof value === "function",
		"Expected startPluginWatcher function",
	),
});

const BINARY = "ESBUILD_BINARY_PATH";

// Imports the plugin watcher, which brings esbuild with it. esbuild reads
// where its program is from the environment as it loads; the variable goes
// again, so the agents and terminals core starts do not inherit it.
export const loadWatcher = async ({ watcher, esbuildBinary }: PluginBuild) => {
	const previous = process.env[BINARY];
	if (esbuildBinary !== undefined) process.env[BINARY] = esbuildBinary;
	try {
		return watcherModule.parse(await import(pathToFileURL(watcher).href));
	} finally {
		if (previous === undefined) delete process.env[BINARY];
		else process.env[BINARY] = previous;
	}
};
