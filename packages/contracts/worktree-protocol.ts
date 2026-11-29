// What a view asks core about its worktree's files, git and search, and what
// its plugin keeps there. Part of the core protocol.
import * as z from "zod";
import { pluginId } from "./plugin-manifest.ts";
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

const inWorktree = { worktree: z.string() };
const atPath = { ...inWorktree, path: z.string() };
const done = z.object({});
const stored = { plugin: pluginId, ...inWorktree, key: z.string().min(1) };

export const worktreeRequests = {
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
	// A commit message from the staged changes, or from all of them when
	// nothing is staged, by the model in settings; takes seconds. `hint` is
	// what the user typed already.
	"git.generateMessage": {
		params: z.object({ ...inWorktree, hint: z.string() }),
		result: z.object({ message: z.string() }),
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
};

export const worktreeEvents = {
	// Files changed in a watched worktree, or git's view of them did.
	"files.changed": z.object(inWorktree),
};
