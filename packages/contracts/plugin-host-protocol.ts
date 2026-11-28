import * as z from "zod";
import { defineProtocol } from "./lib/define.ts";
import { logRecord } from "./log.ts";
import { pluginId } from "./plugin-manifest.ts";
import {
	agentSpawn,
	discovery,
	providerStatus,
	switchedOff,
} from "./providers.ts";

// An event a plugin's backend sends its UI.
export const pluginEvent = z.object({
	plugin: pluginId,
	event: z.string(),
	payload: z.unknown(),
});

// Requests from core to the plugin host, which serves them, the events its
// plugins send their UI, and the host's log lines, which core writes to the
// log file (docs/spec/03-plugins.md, Process model). The same port carries
// pluginCoreProtocol the other way.
export const pluginHostProtocol = defineProtocol({
	requests: {
		// Imports the backend module, an absolute path, and runs its activate.
		// `commands` and `providers` are the ones the manifest contributes: the
		// only ones the plugin may register.
		"plugin.activate": {
			params: z.object({
				id: pluginId,
				main: z.string(),
				commands: z.array(z.string()),
				providers: z.array(z.string()),
			}),
			result: z.object({}),
		},
		"command.run": {
			params: z.object({ command: z.string() }),
			result: z.object({}),
		},
		// Detects a provider's agent and reads its sign-in state, anew on each
		// call.
		"provider.status": {
			params: z.object({ provider: z.string() }),
			result: providerStatus,
		},
		// How to start the provider's agent for a session in the folder, with
		// what yaa switches off.
		"provider.spawn": {
			params: z.object({
				provider: z.string(),
				cwd: z.string(),
				off: switchedOff,
			}),
			result: agentSpawn,
		},
		// The MCP servers and skills the agent would load in the folder, read
		// anew on each call.
		"provider.discover": {
			params: z.object({
				provider: z.string(),
				cwd: z.string(),
				repository: z.string(),
			}),
			result: discovery,
		},
		// A request from a plugin's UI to what its backend serves. The
		// plugin's own protocol types `params` and `result`.
		"plugin.call": {
			params: z.object({
				id: pluginId,
				method: z.string(),
				params: z.unknown(),
			}),
			result: z.object({ result: z.unknown() }),
		},
	},
	events: {
		log: logRecord,
		"plugin.event": pluginEvent,
	},
});

export type PluginHostProtocol = typeof pluginHostProtocol;
export type PluginEvent = z.infer<typeof pluginEvent>;
