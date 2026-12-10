import { type FSWatcher, watch } from "node:fs";
import { readdir, readFile, stat } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { errorMessage } from "@yaa/contracts/errors";
import {
	type PluginManifest,
	pluginManifest,
} from "@yaa/contracts/plugin-manifest";
import type { PluginWatcher, StartPluginWatcher } from "@yaa/contracts/plugins";
import {
	type BuildContext,
	type BuildFailure,
	context,
	type Metafile,
} from "esbuild";
import {
	AGENT_SOURCE,
	BACKEND_SOURCE,
	chunksDir,
	iconFiles,
	nodeBuildOptions,
	type PlannedWrite,
	planNodeWrites,
	planUiWrites,
	pruneChunks,
	uiBuildOptions,
	writeIfChanged,
} from "./build-plugin.ts";

// Short settle window so an editor save (write + rename) triggers one rebuild.
const SETTLE_MS = 50;

const IGNORED_DIRS: ReadonlySet<string> = new Set([
	"dist",
	"node_modules",
	".git",
	"tests",
]);

const SKIPPED_CODES: ReadonlySet<unknown> = new Set([
	"ENOENT",
	"ENOTDIR",
	"EACCES",
	"EPERM",
]);

const isSkipped = (error: unknown) =>
	error instanceof Error && "code" in error && SKIPPED_CODES.has(error.code);

const isBuildFailure = (error: unknown): error is BuildFailure =>
	typeof error === "object" &&
	error !== null &&
	"errors" in error &&
	Array.isArray(error.errors);

const formatBuildError = (error: unknown): string => {
	if (!isBuildFailure(error) || error.errors.length === 0) {
		return errorMessage(error);
	}
	return error.errors
		.map(({ location, text }) => {
			if (location === null) return text;
			// esbuild names files from the process's folder, which says nothing
			// to whoever reads the error.
			return `${resolve(location.file)}:${location.line}:${location.column}: ${text}`;
		})
		.join("\n");
};

const isTemporaryFile = (name: string): boolean =>
	name.endsWith(".tmp") || name.endsWith("~") || name.startsWith(".#");

const metafileInputs = (metafile: Metafile | undefined): Set<string> => {
	const inputs = new Set<string>();
	if (metafile === undefined) return inputs;
	for (const input of Object.keys(metafile.inputs)) {
		if (!input.includes(":")) inputs.add(resolve(input));
	}
	return inputs;
};

type TargetKind = "main" | "agent" | "ui";

type TargetState = {
	key: string;
	ctx: BuildContext;
	inputs: Set<string>;
};

type FolderState = {
	dir: string;
	watchers: Map<string, FSWatcher>;
	targets: Map<TargetKind, TargetState>;
	outputPaths: Set<string>;
	dirty: Set<string | null>;
	timer: NodeJS.Timeout | undefined;
	queue: Promise<void>;
	closed: boolean;
};

const readPluginManifest = async (
	pluginDir: string,
): Promise<PluginManifest | undefined> => {
	let text: string;
	try {
		text = await readFile(join(pluginDir, "plugin.json"), "utf8");
	} catch {
		return undefined;
	}
	let raw: unknown;
	try {
		raw = JSON.parse(text);
	} catch {
		return undefined;
	}
	const parsed = pluginManifest.safeParse(raw);
	return parsed.success ? parsed.data : undefined;
};

const outputPathsOf = (
	pluginDir: string,
	manifest: PluginManifest,
): Set<string> =>
	new Set([
		...[manifest.main, manifest.ui, manifest.styles, manifest.agent]
			.filter((path): path is string => path !== undefined)
			.map((path) => resolve(pluginDir, path)),
		// The UI's chunks, as a folder: their names change with every build.
		...(manifest.ui === undefined ? [] : [chunksDir(pluginDir, manifest.ui)]),
	]);

const folderExists = async (path: string): Promise<boolean> => {
	try {
		return (await stat(path)).isDirectory();
	} catch {
		return false;
	}
};

// Watches plugin source folders and runs incremental esbuild rebuilds on
// change (docs/spec/03-plugins.md).
export const startPluginWatcher: StartPluginWatcher = async ({
	dir,
	modulesDir,
	buildAtStart,
	onEvent,
	onError,
}): Promise<PluginWatcher> => {
	const folders = new Map<string, FolderState>();
	let rootWatcher: FSWatcher | undefined;
	let rootTimer: NodeJS.Timeout | undefined;
	let closed = false;

	const disposeTarget = async (
		state: FolderState,
		kind: TargetKind,
	): Promise<void> => {
		const target = state.targets.get(kind);
		if (target === undefined) return;
		state.targets.delete(kind);
		await target.ctx.dispose().catch(() => undefined);
	};

	const closeFolder = async (folder: string): Promise<void> => {
		const state = folders.get(folder);
		if (state === undefined) return;
		folders.delete(folder);
		state.closed = true;
		clearTimeout(state.timer);
		for (const watcher of state.watchers.values()) watcher.close();
		state.watchers.clear();
		await state.queue.catch(() => undefined);
		await Promise.all([
			disposeTarget(state, "main"),
			disposeTarget(state, "agent"),
			disposeTarget(state, "ui"),
		]);
	};

	const rebuildTarget = async (
		state: FolderState,
		kind: TargetKind,
		key: string,
		options: () => ReturnType<typeof nodeBuildOptions>,
	): Promise<PlannedWrite[]> => {
		let target = state.targets.get(kind);
		if (target !== undefined && target.key !== key) {
			await disposeTarget(state, kind);
			target = undefined;
		}
		if (target === undefined) {
			const ctx = await context(options());
			target = { key, ctx, inputs: new Set() };
			state.targets.set(kind, target);
		}
		const result = await target.ctx.rebuild();
		target.inputs = metafileInputs(result.metafile);
		const files = result.outputFiles ?? [];
		if (kind === "ui") {
			const [out, styles] = key.split("\0");
			if (out === undefined) throw new Error("Missing UI output path");
			return planUiWrites(
				state.dir,
				out,
				styles === "" ? undefined : styles,
				result,
			);
		}
		return planNodeWrites(state.dir, key, files);
	};

	const needsRebuild = (
		state: FolderState,
		kind: TargetKind,
		key: string,
		dirtyPaths: ReadonlySet<string | null>,
		manifestChanged: boolean,
	): boolean => {
		const target = state.targets.get(kind);
		if (target === undefined || target.key !== key) return true;
		if (manifestChanged || dirtyPaths.has(null)) return true;
		const knownByAny = new Set<string>();
		for (const each of state.targets.values()) {
			for (const input of each.inputs) knownByAny.add(input);
		}
		for (const changed of dirtyPaths) {
			if (changed === null) return true;
			if (target.inputs.has(changed) || !knownByAny.has(changed)) return true;
		}
		return false;
	};

	const processFolder = async (
		folder: string,
		state: FolderState,
	): Promise<void> => {
		if (state.closed || closed) return;
		const dirty = new Set(state.dirty);
		state.dirty.clear();

		// Scan subdirectories again in case folders were added or removed.
		await scanSubdirs(folder, state, "");
		if (state.closed || closed) return;

		if (!(await folderExists(state.dir))) {
			await closeFolder(folder);
			onEvent({ kind: "removed", folder });
			return;
		}

		const manifest = await readPluginManifest(state.dir);
		if (manifest === undefined) {
			onEvent({ kind: "manifest-invalid", folder });
			return;
		}
		state.outputPaths = outputPathsOf(state.dir, manifest);

		const manifestPath = resolve(state.dir, "plugin.json");
		const manifestChanged = dirty.has(manifestPath);

		const targets: {
			kind: TargetKind;
			key: string | undefined;
			options: () => ReturnType<typeof nodeBuildOptions>;
		}[] = [
			{
				kind: "main",
				key: manifest.main,
				options: () =>
					nodeBuildOptions(
						state.dir,
						BACKEND_SOURCE,
						manifest.main ?? "",
						modulesDir,
					),
			},
			{
				kind: "agent",
				key: manifest.agent,
				options: () =>
					nodeBuildOptions(
						state.dir,
						AGENT_SOURCE,
						manifest.agent ?? "",
						modulesDir,
					),
			},
			{
				kind: "ui",
				key:
					manifest.ui === undefined
						? undefined
						: `${manifest.ui}\0${manifest.styles ?? ""}`,
				options: () => uiBuildOptions(state.dir, manifest.ui ?? "", modulesDir),
			},
		];

		// Dispose targets removed from the manifest.
		for (const { kind, key } of targets) {
			if (key === undefined) await disposeTarget(state, kind);
		}

		const planned = new Map<TargetKind, PlannedWrite[]>();
		try {
			// Build all affected targets before writing anything to disk, so a
			// failure in one target leaves the previous built output intact.
			for (const { kind, key, options } of targets) {
				if (key === undefined) continue;
				if (!needsRebuild(state, kind, key, dirty, manifestChanged)) continue;
				planned.set(kind, await rebuildTarget(state, kind, key, options));
			}
		} catch (error) {
			if (!state.closed && !closed) {
				onEvent({ kind: "failed", folder, error: formatBuildError(error) });
			}
			return;
		}

		if (state.closed || closed) return;

		const backendWrites = planned.get("main");
		const agentWrites = planned.get("agent");
		const uiWrites = planned.get("ui");

		const [backendChanged, agentChanged, uiBuildChanged] = await Promise.all([
			backendWrites === undefined ? false : writeIfChanged(backendWrites),
			agentWrites === undefined ? false : writeIfChanged(agentWrites),
			uiWrites === undefined ? false : writeIfChanged(uiWrites),
		]);
		if (uiWrites !== undefined && manifest.ui !== undefined) {
			await pruneChunks(state.dir, manifest.ui, uiWrites);
		}

		const icons = new Set(
			iconFiles(manifest).map((path) => resolve(state.dir, path)),
		);
		const iconChanged = [...dirty].some(
			(path) => path !== null && icons.has(path),
		);

		if (!state.closed && !closed) {
			onEvent({
				kind: "built",
				folder,
				backendChanged,
				uiChanged: uiBuildChanged || iconChanged,
				agentChanged,
			});
		}
	};

	const schedule = (
		folder: string,
		state: FolderState,
		changedPath: string | null,
	) => {
		if (state.closed || closed) return;
		if (
			changedPath !== null &&
			(state.outputPaths.has(changedPath) ||
				state.outputPaths.has(dirname(changedPath)))
		) {
			return;
		}
		state.dirty.add(changedPath);
		clearTimeout(state.timer);
		state.timer = setTimeout(() => {
			state.timer = undefined;
			state.queue = state.queue
				.then(() => processFolder(folder, state))
				.catch(onError);
		}, SETTLE_MS);
	};

	const dropSubdir = (state: FolderState, rel: string) => {
		const prefix = rel === "" ? "" : `${rel}/`;
		for (const [watched, watcher] of state.watchers) {
			if (rel === "" || watched === rel || watched.startsWith(prefix)) {
				watcher.close();
				state.watchers.delete(watched);
			}
		}
	};

	const scanSubdirs = async (
		folder: string,
		state: FolderState,
		rel: string,
	): Promise<void> => {
		if (state.closed || closed) return;
		const full = rel === "" ? state.dir : join(state.dir, rel);
		try {
			if (!state.watchers.has(rel)) {
				const watcher = watch(full, (_event, name) => {
					if (name === null) {
						schedule(folder, state, null);
						return;
					}
					const entry = String(name);
					if (isTemporaryFile(entry) || IGNORED_DIRS.has(entry)) return;
					schedule(folder, state, resolve(full, entry));
				});
				watcher.on("error", () => dropSubdir(state, rel));
				state.watchers.set(rel, watcher);
			}
			const entries = await readdir(full, { withFileTypes: true });
			const prefix = rel === "" ? "" : `${rel}/`;
			const subdirs = new Set(
				entries
					.filter(
						(entry) =>
							entry.isDirectory() &&
							!entry.name.startsWith(".") &&
							!IGNORED_DIRS.has(entry.name),
					)
					.map((entry) => `${prefix}${entry.name}`),
			);
			for (const watched of [...state.watchers.keys()]) {
				const isDirectChild =
					watched !== rel &&
					watched.startsWith(prefix) &&
					!watched.slice(prefix.length).includes("/");
				if (isDirectChild && !subdirs.has(watched)) dropSubdir(state, watched);
			}
			for (const child of subdirs) {
				await scanSubdirs(folder, state, child);
			}
		} catch (error) {
			if (!isSkipped(error)) throw error;
			dropSubdir(state, rel);
		}
	};

	const watchFolder = async (folder: string, initialBuild: boolean) => {
		if (closed || folders.has(folder)) return;
		const pluginDir = join(dir, folder);
		const manifest = await readPluginManifest(pluginDir);
		const state: FolderState = {
			dir: pluginDir,
			watchers: new Map(),
			targets: new Map(),
			outputPaths:
				manifest === undefined ? new Set() : outputPathsOf(pluginDir, manifest),
			dirty: new Set(),
			timer: undefined,
			queue: Promise.resolve(),
			closed: false,
		};
		folders.set(folder, state);
		await scanSubdirs(folder, state, "");
		if (initialBuild)
			schedule(folder, state, resolve(pluginDir, "plugin.json"));
	};

	const syncRoot = async (initial: boolean) => {
		if (closed) return;
		let entries: string[];
		try {
			entries = (await readdir(dir, { withFileTypes: true }))
				.filter((entry) => entry.isDirectory() && !entry.name.startsWith("."))
				.map((entry) => entry.name)
				.sort();
		} catch (error) {
			if (isSkipped(error)) return;
			throw error;
		}
		const present = new Set(entries);
		for (const existing of [...folders.keys()]) {
			if (!present.has(existing)) {
				await closeFolder(existing);
				if (!closed) onEvent({ kind: "removed", folder: existing });
			}
		}
		for (const folder of entries) {
			if (!folders.has(folder)) {
				await watchFolder(folder, buildAtStart || !initial);
			}
		}
	};

	await syncRoot(true);

	// One at a time, so a new folder is watched once.
	let syncing = Promise.resolve();
	const sync = () => {
		syncing = syncing.then(() => syncRoot(false)).catch(onError);
		return syncing;
	};

	try {
		rootWatcher = watch(dir, (_event, name) => {
			if (name !== null && isTemporaryFile(String(name))) return;
			clearTimeout(rootTimer);
			rootTimer = setTimeout(() => {
				rootTimer = undefined;
				void sync();
			}, SETTLE_MS);
		});
		rootWatcher.on("error", onError);
	} catch (error) {
		if (!isSkipped(error)) throw error;
	}

	return {
		async rebuild(folder) {
			// A folder just made may not be watched yet.
			await sync();
			const state = folders.get(folder);
			if (state === undefined) return;
			clearTimeout(state.timer);
			state.timer = undefined;
			state.dirty.add(null);
			state.queue = state.queue
				.then(() => processFolder(folder, state))
				.catch(onError);
			await state.queue;
		},
		async close() {
			closed = true;
			clearTimeout(rootTimer);
			rootWatcher?.close();
			await Promise.all([...folders.keys()].map(closeFolder));
		},
	};
};
