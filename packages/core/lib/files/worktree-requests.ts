import type { CoreProtocol } from "@yaa/contracts/core-protocol";
import type { Worktree } from "@yaa/contracts/projects";
import type { Caller, Handlers } from "@yaa/contracts/server";
import type { worktreeRequests } from "@yaa/contracts/worktree-protocol";
import type { TextSearch } from "../search/text-search.ts";
import type { PluginStore } from "../storage/plugin-store.ts";
import type { WorktreeFiles } from "./file-operations.ts";
import { fetchImage } from "./remote-image.ts";
import type { WorktreeWatches } from "./worktree-watches.ts";

export type WorktreeRequestsOptions = {
	worktree(id: string): Pick<Worktree, "path">;
	files: WorktreeFiles;
	watches: WorktreeWatches;
	search: TextSearch;
	store: PluginStore;
	// Has main show a path in the system's file manager: a folder opened, or
	// an item shown in its folder.
	reveal(path: string, open: boolean): void;
	// The paths of the files another app put on the system's clipboard,
	// which only main can read.
	copiedFiles(): Promise<string[]>;
	// Whether a worktree's folder is on another machine, where this one's
	// file manager cannot show it.
	remote(root: string): boolean;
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
	files,
	watches,
	search,
	store,
	reveal,
	copiedFiles,
	remote,
}: WorktreeRequestsOptions): WorktreeRequestHandlers => {
	const pathOf = (id: string) => worktree(id).path;
	// Each worktree's watching callers, with what stops waiting for their
	// connection to close.
	const watchers = new Map<string, Map<Caller, () => void>>();
	const release = (id: string, caller: Caller) => {
		const holding = watchers.get(id);
		const forget = holding?.get(caller);
		if (holding === undefined || forget === undefined) return;
		forget();
		holding.delete(caller);
		if (holding.size > 0) return;
		watchers.delete(id);
		watches.unwatch(id);
	};

	return {
		"files.readDir": async (params) => ({
			entries: await files.readFolder(pathOf(params.worktree), params.path),
		}),
		"files.read": (params) =>
			files.readText(pathOf(params.worktree), params.path),
		"files.readBytes": (params) =>
			files.readBytes(pathOf(params.worktree), params.path),
		"files.fetchImage": ({ url }) => fetchImage(url),
		"files.write": (params) =>
			files.writeText(
				pathOf(params.worktree),
				params.path,
				params.text,
				params.version,
			),
		"files.create": async (params) => {
			await files.createPath(pathOf(params.worktree), params.path);
			return {};
		},
		"files.rename": async (params) => {
			await files.renamePath(pathOf(params.worktree), params.from, params.to);
			return {};
		},
		"files.remove": async (params) => {
			await files.removePath(pathOf(params.worktree), params.path);
			return {};
		},
		// The clipboard's files are on this machine, so only a worktree here
		// takes them.
		"files.paste": async (params) => {
			const root = pathOf(params.worktree);
			if (remote(root)) throw new Error("The folder is on an SSH host");
			const sources = await copiedFiles();
			if (sources.length === 0) throw new Error("No files copied");
			return { paths: await files.copyInto(root, params.path, sources) };
		},
		"files.reveal": async (params) => {
			if (remote(pathOf(params.worktree))) {
				throw new Error("The folder is on an SSH host");
			}
			reveal(
				await files.revealedPath(pathOf(params.worktree), params.path),
				params.path === "",
			);
			return {};
		},
		"files.watch": async ({ worktree: id }, caller) => {
			const holding = watchers.get(id) ?? new Map<Caller, () => void>();
			watchers.set(id, holding);
			if (!holding.has(caller)) {
				holding.set(
					caller,
					caller.onClose(() => release(id, caller)),
				);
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
		"search.text": ({ query, ...at }) =>
			search.search(at, pathOf(at.worktree), query),
		"storage.get": (params) => ({ value: store.get(params) ?? null }),
		"storage.set": ({ value, ...at }) => {
			store.set(at, value);
			return {};
		},
	};
};
