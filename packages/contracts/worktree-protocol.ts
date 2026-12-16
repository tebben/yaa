// What a view asks core about its worktree's files and search, and what its
// plugin keeps there. Part of the core protocol.
import * as z from "zod";
import { pluginId } from "./plugin-manifest.ts";
import { textMatch, textQuery, textSearchResult } from "./text-search.ts";
import {
	dirEntry,
	fileBytes,
	fileContent,
	fileWrite,
	remoteImage,
} from "./worktree-files.ts";

const inWorktree = { worktree: z.string() };
const atPath = { ...inWorktree, path: z.string() };
const done = z.object({});
const stored = { plugin: pluginId, ...inWorktree, key: z.string().min(1) };

export const worktreeRequests = {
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
	// Copies the files and folders another app put on the system's clipboard
	// into the folder at `path`; the paths they got, in order.
	"files.paste": {
		params: z.object(atPath),
		result: z.object({ paths: z.array(z.string()) }),
	},
	// Shows the file or folder in the system's file manager; the empty path
	// opens the worktree's folder.
	"files.reveal": { params: z.object(atPath), result: done },
	// `files.changed` follows for a watched worktree until it is unwatched.
	"files.watch": { params: z.object(inWorktree), result: done },
	"files.unwatch": { params: z.object(inWorktree), result: done },
	// One search runs for each plugin and worktree; a newer one ends it.
	// `search.matches` carries its matches as they are found, under `search`,
	// which the caller picks; the answer holds all of them, sorted.
	"search.text": {
		params: z.object({
			plugin: pluginId,
			...inWorktree,
			search: z.number().int(),
			query: textQuery,
		}),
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
};

export const worktreeEvents = {
	// Files changed in a watched worktree, or git's view of them did.
	"files.changed": z.object(inWorktree),
	// Matches of a running search, in the order ripgrep found them.
	"search.matches": z.object({
		plugin: pluginId,
		...inWorktree,
		search: z.number().int(),
		matches: z.array(textMatch),
	}),
};
