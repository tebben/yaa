import * as z from "zod";
import { defineProtocol } from "./lib/define.ts";
import { logRecord } from "./log.ts";
import { pluginId } from "./plugin-manifest.ts";
import { worktree } from "./projects.ts";
import {
	agentSpawn,
	discovery,
	providerStatus,
	switchedOff,
} from "./providers.ts";
import { textQuery, textSearchResult } from "./text-search.ts";
import {
	dirEntry,
	fileBytes,
	fileContent,
	fileWrite,
	gitAction,
	gitChange,
	gitFiles,
	gitSection,
	gitSource,
	remoteImage,
} from "./worktree-files.ts";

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

const inWorktree = { worktree: z.string() };
const atPath = { ...inWorktree, path: z.string() };
const done = z.object({});
// One value a plugin keeps for a worktree, as JSON text.
const stored = { plugin: pluginId, ...inWorktree, key: z.string().min(1) };

// Requests from the plugin host to core: what the plugin API reads and does
// in a worktree. Paths are relative to the worktree's folder, with `/`.
export const pluginCoreProtocol = defineProtocol({
	requests: {
		"worktrees.get": {
			params: z.object({ id: z.string() }),
			result: worktree,
		},
		"git.files": { params: z.object(inWorktree), result: gitFiles },
		"git.ignored": {
			params: z.object(inWorktree),
			result: z.object({ paths: z.array(z.string()) }),
		},
		"git.changes": {
			params: z.object(inWorktree),
			result: z.object({ changes: z.array(gitChange) }),
		},
		"git.read": {
			params: z.object({ ...atPath, source: gitSource }),
			result: fileContent,
		},
		"git.change": {
			params: z.object({
				...inWorktree,
				action: gitAction,
				section: gitSection,
				paths: z.array(z.string()).min(1),
			}),
			result: done,
		},
		"git.commit": {
			params: z.object({ ...inWorktree, message: z.string().min(1) }),
			result: done,
		},
		"files.readDir": {
			params: z.object(atPath),
			result: z.object({ entries: z.array(dirEntry) }),
		},
		"files.read": { params: z.object(atPath), result: fileContent },
		"files.readBytes": { params: z.object(atPath), result: fileBytes },
		"files.fetchImage": {
			params: z.object({ url: z.string().url() }),
			result: remoteImage,
		},
		"files.write": {
			params: z.object({
				...atPath,
				text: z.string(),
				version: z.string().nullable(),
			}),
			result: fileWrite,
		},
		"files.create": { params: z.object(atPath), result: done },
		"files.rename": {
			params: z.object({ ...inWorktree, from: z.string(), to: z.string() }),
			result: done,
		},
		"files.remove": { params: z.object(atPath), result: done },
		// `files.changed` follows for a watched worktree until it is unwatched.
		"files.watch": { params: z.object(inWorktree), result: done },
		"files.unwatch": { params: z.object(inWorktree), result: done },
		// One search runs for each plugin and worktree; a newer one ends it.
		"search.text": {
			params: z.object({ plugin: pluginId, ...inWorktree, query: textQuery }),
			result: textSearchResult,
		},
		"storage.get": {
			params: z.object(stored),
			result: z.object({ value: z.string().nullable() }),
		},
		// A null value removes the key.
		"storage.set": {
			params: z.object({ ...stored, value: z.string().nullable() }),
			result: done,
		},
	},
	events: {
		"files.changed": z.object(inWorktree),
	},
});

export type PluginCoreProtocol = typeof pluginCoreProtocol;
