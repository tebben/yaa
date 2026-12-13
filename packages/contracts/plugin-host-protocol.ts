import * as z from "zod";
import {
	connectorCallResult,
	connectorReport,
	keyringStatus,
} from "./connectors.ts";
import {
	documentContent,
	extractedFile,
	fact,
	factInput,
	kbPluginEvent,
	kbRights,
	pluginSpace,
	searchQuery,
	searchResult,
	sourcePage,
} from "./kb.ts";
import { defineProtocol } from "./lib/define.ts";
import type { Port } from "./lib/port.ts";
import { splitPort } from "./lib/split-port.ts";
import { yaaLink } from "./links.ts";
import { logRecord } from "./log.ts";
import { pluginId } from "./plugin-manifest.ts";
import {
	agentSpawn,
	discovery,
	providerStatus,
	quota,
	requestUsages,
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
// log file (docs/spec/03-plugins.md, Process model). The same physical port
// carries `pluginCoreProtocol` in the other direction via `pluginHostChannels`.
export const pluginHostProtocol = defineProtocol({
	requests: {
		// Imports the backend module, an absolute path, and runs its activate.
		// `commands`, `providers` and `connectors` are the ones the manifest
		// contributes: the only ones the plugin may register.
		"plugin.activate": {
			params: z.object({
				id: pluginId,
				main: z.string(),
				commands: z.array(z.string()),
				providers: z.array(z.string()),
				connectors: z.array(z.string()).default([]),
				kbExtractors: z.array(z.string()).default([]),
				kbOcrEngines: z.array(z.string()).default([]),
				kbSources: z.array(z.string()).default([]),
				workflowSteps: z.array(z.string()).default([]),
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
			params: z.object({
				provider: z.string(),
				// The SSH host the agent runs on; this machine without it.
				host: z.string().exactOptional(),
			}),
			result: providerStatus,
		},
		// How to start the provider's agent for a session in the folder, with
		// what yaa switches off.
		"provider.spawn": {
			params: z.object({
				provider: z.string(),
				cwd: z.string(),
				off: switchedOff,
				// The SSH host the agent runs on; this machine without it.
				host: z.string().exactOptional(),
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
				// The SSH host the agent runs on; this machine without it.
				host: z.string().exactOptional(),
			}),
			result: discovery,
		},
		// What the requests of an agent session that ended after `after` and up
		// to `until` used, oldest first, read from the agent's own record.
		"provider.usageLog": {
			params: z.object({
				provider: z.string(),
				session: z.string(),
				after: z.number(),
				until: z.number(),
				// The SSH host the agent runs on; this machine without it.
				host: z.string().exactOptional(),
			}),
			result: requestUsages,
		},
		// How much of the subscription limits of the provider's agent is used,
		// read anew on each call; null when the agent is not installed or not on
		// a subscription.
		"provider.quota": {
			params: z.object({
				provider: z.string(),
				// The SSH host the agent runs on; this machine without it.
				host: z.string().exactOptional(),
			}),
			result: quota.nullable(),
		},
		// Detects a connector and checks its sign-in state anew on each call.
		"connector.status": {
			params: z.object({ connector: z.string() }),
			result: connectorReport,
		},
		// Submits a connector's sign-in action (such as a form or dev toggle).
		"connector.signIn": {
			params: z.object({
				connector: z.string(),
				values: z.record(z.string(), z.string()),
			}),
			result: connectorReport,
		},
		// Signs a connector out (for non-terminal auth).
		"connector.signOut": {
			params: z.object({ connector: z.string() }),
			result: connectorReport,
		},
		// Calls a method on a connector's typed service.
		"connector.call": {
			params: z.object({
				connector: z.string(),
				method: z.string(),
				params: z.unknown(),
			}),
			result: connectorCallResult,
		},
		// A file read by a plugin's knowledge base extractor, its bytes in
		// base64.
		"kb.extract": {
			params: z.object({
				extractor: z.string(),
				name: z.string(),
				base64: z.string(),
			}),
			result: extractedFile,
		},
		// A scanned page, a PNG in base64, read by a plugin's OCR engine.
		"kb.ocr": {
			params: z.object({ engine: z.string(), png: z.string() }),
			result: z.object({ markdown: z.string() }),
		},
		// The items of a plugin's knowledge base source from the cursor on.
		"kb.source.fetch": {
			params: z.object({ source: z.string(), cursor: z.string().nullable() }),
			result: sourcePage,
		},
		// What a plugin that watches the knowledge base hears.
		"kb.event": {
			params: z.object({ plugin: pluginId, event: kbPluginEvent }),
			result: z.object({}),
		},
		// Runs a step of a plugin's step type for a workflow run
		// (docs/spec/10-workflows.md, Plugins), its text settings rendered;
		// `call` names this run of it, for its log lines and to cancel it.
		"workflow.step.run": {
			params: z.object({
				step: z.string(),
				call: z.string(),
				settings: z.record(z.string(), z.unknown()),
				run: z.object({
					id: z.string(),
					workflow: z.string(),
					step: z.string(),
				}),
				project: z.object({ id: z.string(), path: z.string() }),
				worktree: z
					.object({ id: z.string(), path: z.string(), branch: z.string() })
					.nullable(),
			}),
			result: z.object({ output: z.record(z.string(), z.unknown()) }),
		},
		// The run stopped: the step's signal aborts.
		"workflow.step.cancel": {
			params: z.object({ call: z.string() }),
			result: z.object({}),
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

// Requests from the plugin host to core: keyring secrets, app-wide plugin
// storage, and calling another plugin's connector service.
export const pluginCoreProtocol = defineProtocol({
	requests: {
		"secrets.status": {
			params: z.object({}),
			result: keyringStatus,
		},
		"secrets.get": {
			params: z.object({ plugin: pluginId, key: z.string() }),
			result: z.object({ value: z.string().nullable() }),
		},
		"secrets.set": {
			params: z.object({
				plugin: pluginId,
				key: z.string(),
				value: z.string(),
			}),
			result: z.object({}),
		},
		"secrets.delete": {
			params: z.object({ plugin: pluginId, key: z.string() }),
			result: z.object({}),
		},
		"storage.get": {
			params: z.object({ plugin: pluginId, key: z.string() }),
			result: z.object({ value: z.string().nullable() }),
		},
		"storage.set": {
			params: z.object({
				plugin: pluginId,
				key: z.string(),
				value: z.string().nullable(),
			}),
			result: z.object({}),
		},
		// A notification from the plugin (docs/spec/03-plugins.md).
		"notifications.post": {
			params: z.object({
				plugin: pluginId,
				title: z.string(),
				body: z.string(),
				link: yaaLink.optional(),
				key: z.string().optional(),
			}),
			result: z.object({}),
		},
		"connector.call": {
			params: z.object({
				connector: z.string(),
				method: z.string(),
				params: z.unknown(),
			}),
			result: connectorCallResult,
		},
		// The knowledge base within the plugin's grant
		// (docs/spec/16-knowledge-base.md, Agents and plugins): the spaces it
		// owns, and those the user let it use.
		"kb.spaces": {
			params: z.object({ plugin: pluginId }),
			result: z.object({ spaces: z.array(pluginSpace) }),
		},
		// Searches the spaces it may read, or those of them it names.
		"kb.search": {
			params: z.object({ plugin: pluginId, query: searchQuery }),
			result: searchResult,
		},
		"kb.document": {
			params: z.object({ plugin: pluginId, id: z.number().int() }),
			result: documentContent,
		},
		// Text as a Markdown document, or a file in base64, into a space it
		// may write.
		"kb.ingest": {
			params: z.object({
				plugin: pluginId,
				space: z.string(),
				item: z.discriminatedUnion("type", [
					z.object({
						type: z.literal("markdown"),
						title: z.string().min(1),
						text: z.string().min(1),
					}),
					z.object({
						type: z.literal("file"),
						name: z.string().min(1),
						base64: z.string(),
					}),
				]),
			}),
			result: z.object({ document: z.number().int() }),
		},
		// An active fact, in a space it may write.
		"kb.remember": {
			params: z.object({ plugin: pluginId, fact: factInput }),
			result: z.object({ fact }),
		},
		"kb.forget": {
			params: z.object({
				plugin: pluginId,
				what: z.discriminatedUnion("type", [
					z.object({ type: z.literal("document"), id: z.number().int() }),
					z.object({ type: z.literal("fact"), id: z.number().int() }),
				]),
			}),
			result: z.object({}),
		},
		// Asks the user, once, to let the plugin use spaces it does not own.
		"kb.requestAccess": {
			params: z.object({
				plugin: pluginId,
				spaces: z.array(z.string()).min(1),
				rights: kbRights,
				reason: z.string().min(1),
			}),
			result: z.object({
				granted: z.array(z.string()),
				waiting: z.array(z.string()),
				refused: z.array(z.string()),
			}),
		},
		// Whether the plugin hears the knowledge base's events.
		"kb.watch": {
			params: z.object({ plugin: pluginId, watching: z.boolean() }),
			result: z.object({}),
		},
		// An event the plugin's manifest declares in `workflowEvents`, onto the
		// app's event bus; without a project it reaches every project.
		"events.publish": {
			params: z.object({
				plugin: pluginId,
				name: z.string(),
				project: z.string().nullable(),
				data: z.record(z.string(), z.unknown()),
			}),
			result: z.object({}),
		},
		// A line for the log of the workflow step the plugin runs.
		"workflow.step.log": {
			params: z.object({ call: z.string(), text: z.string() }),
			result: z.object({}),
		},
		// What a plugin asks of the SSH host of a listed project, where a
		// provider's agent runs (docs/decisions/0119-ssh-projects.md): the path
		// of a program on its PATH, a program run to its end, a file's bytes in
		// base64 and a folder's entries; null and none for what is not there. A
		// leading ~ in a path is the home folder there.
		"host.find": {
			params: z.object({ host: z.string(), name: z.string() }),
			result: z.object({ path: z.string().nullable() }),
		},
		"host.run": {
			params: z.object({
				host: z.string(),
				path: z.string(),
				args: z.array(z.string()),
				cwd: z.string().exactOptional(),
				env: z.record(z.string(), z.string()).exactOptional(),
				input: z.string().exactOptional(),
				timeoutMs: z.number().exactOptional(),
			}),
			result: z.object({
				code: z.number(),
				stdout: z.string(),
				stderr: z.string(),
			}),
		},
		"host.read": {
			params: z.object({ host: z.string(), path: z.string() }),
			result: z.object({ base64: z.string().nullable() }),
		},
		"host.readDir": {
			params: z.object({ host: z.string(), path: z.string() }),
			result: z.object({
				entries: z.array(z.object({ name: z.string(), folder: z.boolean() })),
			}),
		},
	},
	events: {},
});

export const pluginHostChannels = (port: Port): { host: Port; core: Port } => {
	const [host, core] = splitPort(port, "host", "core");
	return { host, core };
};

export type PluginHostProtocol = typeof pluginHostProtocol;
export type PluginCoreProtocol = typeof pluginCoreProtocol;
export type PluginEvent = z.infer<typeof pluginEvent>;
