import type { CoreProtocol } from "@yaa/contracts/core-protocol";
import type { Worktree } from "@yaa/contracts/projects";
import type { Caller, Handlers } from "@yaa/contracts/server";
import type { worktreeRequests } from "@yaa/contracts/worktree-protocol";
import type { GeneratedText } from "../generate/generated-text.ts";
import type { GitService } from "../git/git-service.ts";
import type { TextSearch } from "../search/text-search.ts";
import type { PluginStore } from "../storage/plugin-store.ts";
import {
	createFile,
	readBytes,
	readFolder,
	readText,
	removePath,
	renamePath,
	writeText,
} from "./file-operations.ts";
import { fetchImage } from "./remote-image.ts";
import type { WorktreeWatches } from "./worktree-watches.ts";

export type WorktreeRequestsOptions = {
	worktree(id: string): Pick<Worktree, "path">;
	git: Pick<
		GitService,
		"files" | "ignored" | "changes" | "read" | "change" | "commit"
	>;
	watches: WorktreeWatches;
	search: TextSearch;
	store: PluginStore;
	generate: Pick<GeneratedText, "commitMessage">;
};

export type WorktreeRequestHandlers = Pick<
	Handlers<CoreProtocol, [Caller]>,
	keyof typeof worktreeRequests
>;

// Core's answers to what views ask about their worktrees
// (docs/spec/03-plugins.md). A worktree is watched while a connection that
// asked for it is there.
export const createWorktreeRequests = ({
	worktree,
	git,
	watches,
	search,
	store,
	generate,
}: WorktreeRequestsOptions): WorktreeRequestHandlers => {
	const pathOf = (id: string) => worktree(id).path;
	const watchers = new Map<string, Set<Caller>>();
	const release = (id: string, caller: Caller) => {
		const holding = watchers.get(id);
		if (holding?.delete(caller) !== true || holding.size > 0) return;
		watchers.delete(id);
		watches.unwatch(id);
	};

	return {
		"git.files": (params) => git.files(pathOf(params.worktree)),
		"git.ignored": async (params) => ({
			paths: await git.ignored(pathOf(params.worktree)),
		}),
		"git.changes": async (params) => ({
			changes: await git.changes(pathOf(params.worktree)),
		}),
		"git.read": ({ worktree, source, path }) =>
			git.read(pathOf(worktree), source, path),
		"git.change": async ({ worktree, action, section, paths }) => {
			await git.change(pathOf(worktree), action, section, paths);
			return {};
		},
		"git.commit": async ({ worktree, message }) => {
			await git.commit(pathOf(worktree), message);
			return {};
		},
		"git.generateMessage": async ({ worktree, hint }) => ({
			message: await generate.commitMessage(pathOf(worktree), hint),
		}),
		"files.readDir": async (params) => ({
			entries: await readFolder(pathOf(params.worktree), params.path),
		}),
		"files.read": (params) => readText(pathOf(params.worktree), params.path),
		"files.readBytes": (params) =>
			readBytes(pathOf(params.worktree), params.path),
		"files.fetchImage": ({ url }) => fetchImage(url),
		"files.write": (params) =>
			writeText(
				pathOf(params.worktree),
				params.path,
				params.text,
				params.version,
			),
		"files.create": async (params) => {
			await createFile(pathOf(params.worktree), params.path);
			return {};
		},
		"files.rename": async (params) => {
			await renamePath(pathOf(params.worktree), params.from, params.to);
			return {};
		},
		"files.remove": async (params) => {
			await removePath(pathOf(params.worktree), params.path);
			return {};
		},
		"files.watch": async ({ worktree: id }, caller) => {
			const holding = watchers.get(id) ?? new Set();
			watchers.set(id, holding);
			if (!holding.has(caller)) {
				holding.add(caller);
				caller.onClose(() => release(id, caller));
			}
			try {
				await watches.watch(id);
			} catch (error) {
				release(id, caller);
				throw error;
			}
			return {};
		},
		"files.unwatch": ({ worktree: id }, caller) => {
			release(id, caller);
			return {};
		},
		"search.text": ({ plugin, worktree, query }) =>
			search.search(`${plugin} ${worktree}`, pathOf(worktree), query),
		"storage.get": (params) => ({ value: store.get(params) ?? null }),
		"storage.set": ({ value, ...at }) => {
			store.set(at, value);
			return {};
		},
	};
};
