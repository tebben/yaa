import type { CoreProtocol } from "@yaa/contracts/core-protocol";
import type { Worktree } from "@yaa/contracts/projects";
import type { Caller, Handlers } from "@yaa/contracts/server";
import type { worktreeRequests } from "@yaa/contracts/worktree-protocol";
import type { TextSearch } from "../search/text-search.ts";
import type { PluginStore } from "../storage/plugin-store.ts";
import {
	createPath,
	readBytes,
	readFolder,
	readText,
	removePath,
	renamePath,
	revealedPath,
	writeText,
} from "./file-operations.ts";
import { fetchImage } from "./remote-image.ts";
import type { WorktreeWatches } from "./worktree-watches.ts";

export type WorktreeRequestsOptions = {
	worktree(id: string): Pick<Worktree, "path">;
	watches: WorktreeWatches;
	search: TextSearch;
	store: PluginStore;
	// Has main show a path in the system's file manager: a folder opened, or
	// an item shown in its folder.
	reveal(path: string, open: boolean): void;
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
	watches,
	search,
	store,
	reveal,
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
			await createPath(pathOf(params.worktree), params.path);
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
		"files.reveal": async (params) => {
			reveal(
				await revealedPath(pathOf(params.worktree), params.path),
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
