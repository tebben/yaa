import { type FSWatcher, watch } from "node:fs";
import { readdir, readFile, stat } from "node:fs/promises";
import { basename, join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { type KbSource, syncMode } from "@yaa/contracts/kb";
import * as z from "zod";
import type { Blobs } from "./blobs.ts";
import type { DocumentStore } from "./documents.ts";
import { kindOf } from "./kinds.ts";

const sourceRow = z.object({
	id: z.number(),
	path: z.string(),
	space: z.string(),
	mode: syncMode,
	synced_at: z.number().nullable(),
	documents: z.number(),
});

const SELECT_SOURCE = `SELECT s.id, s.path, s.space, s.mode, s.synced_at,
	(SELECT count(*) FROM documents d WHERE d.source = s.id) AS documents
	FROM sources s`;

const toSource = (raw: unknown): KbSource => {
	const row = sourceRow.parse(raw);
	return {
		id: row.id,
		path: row.path,
		space: row.space,
		mode: row.mode,
		documents: row.documents,
		syncedAt: row.synced_at,
	};
};

// Folders and files a sync skips: hidden ones and dependency folders.
const skipped = (name: string) =>
	name.startsWith(".") || name === "node_modules";

const filesIn = async (dir: string): Promise<string[]> => {
	const entries = await readdir(dir, { withFileTypes: true });
	const nested = await Promise.all(
		entries
			.filter((entry) => !skipped(entry.name))
			.map(async (entry) => {
				const path = join(dir, entry.name);
				if (entry.isDirectory()) return filesIn(path);
				return entry.isFile() && kindOf(path) !== undefined ? [path] : [];
			}),
	);
	return nested.flat();
};

// How long a watched folder stays quiet before it syncs: saving a file is
// often several writes.
const SETTLE_MS = 800;

// Folder sources (docs/spec/16-knowledge-base.md, Sources): Once ingests what
// is there when added or synced; Watch also follows changes. A sync looks
// at a file again only when its modified time moved, and runs it again only
// when its content hash changed. Deleted files stay in the KB.
export const createSources = ({
	db,
	blobs,
	documents,
	queue,
	now,
	onChange,
	onError,
}: {
	db: DatabaseSync;
	blobs: Blobs;
	documents: DocumentStore;
	queue(document: number): void;
	now: () => number;
	onChange(): void;
	onError(source: KbSource, error: unknown): void;
}) => {
	const watchers = new Map<number, FSWatcher>();
	const settling = new Map<number, NodeJS.Timeout>();

	const get = (id: number): KbSource => {
		const row = db.prepare(`${SELECT_SOURCE} WHERE s.id = ?`).get(id);
		if (row === undefined) throw new Error(`No source ${id}`);
		return toSource(row);
	};

	const sync = async (id: number): Promise<number> => {
		const source = get(id);
		let queued = 0;
		for (const path of await filesIn(source.path)) {
			const kind = kindOf(path);
			if (kind === undefined) continue;
			const { mtimeMs } = await stat(path);
			const known = documents.bySource(id, path);
			if (known !== undefined && known.changedAt === Math.floor(mtimeMs)) {
				continue;
			}
			const bytes = await readFile(path);
			const hash = blobs.put(bytes);
			if (known === undefined) {
				queue(
					documents.add({
						space: source.space,
						source: id,
						title: basename(path),
						titleBy: "name",
						kind,
						sourceUri: path,
						hash,
						bytes: bytes.length,
						changedAt: Math.floor(mtimeMs),
					}),
				);
				queued += 1;
			} else if (known.hash !== hash) {
				const old = known.hash;
				documents.replaceContent(
					known.id,
					hash,
					bytes.length,
					Math.floor(mtimeMs),
				);
				if (!documents.hashUsed(old)) blobs.remove(old);
				queue(known.id);
				queued += 1;
			} else {
				documents.replaceContent(
					known.id,
					hash,
					bytes.length,
					Math.floor(mtimeMs),
				);
			}
		}
		db.prepare("UPDATE sources SET synced_at = ? WHERE id = ?").run(now(), id);
		onChange();
		return queued;
	};

	const startWatching = (source: KbSource) => {
		if (source.mode !== "watch" || watchers.has(source.id)) return;
		const watcher = watch(source.path, { recursive: true }, () => {
			clearTimeout(settling.get(source.id));
			settling.set(
				source.id,
				setTimeout(() => {
					sync(source.id).catch((error: unknown) => onError(source, error));
				}, SETTLE_MS),
			);
		});
		watcher.on("error", (error) => onError(source, error));
		watchers.set(source.id, watcher);
	};

	const stopWatching = (id: number) => {
		watchers.get(id)?.close();
		watchers.delete(id);
		clearTimeout(settling.get(id));
		settling.delete(id);
	};

	const list = (): KbSource[] =>
		db.prepare(`${SELECT_SOURCE} ORDER BY s.path`).all().map(toSource);

	return {
		list,
		sync,
		add(path: string, space: string, mode: KbSource["mode"]): KbSource {
			const row = db
				.prepare(
					"INSERT INTO sources (path, space, mode) VALUES (?, ?, ?) RETURNING id",
				)
				.get(path, space, mode);
			const source = get(z.object({ id: z.number() }).parse(row).id);
			startWatching(source);
			return source;
		},
		remove(id: number) {
			stopWatching(id);
			db.prepare("DELETE FROM sources WHERE id = ?").run(id);
		},
		// Watches the Watch folders, and syncs every folder once, at open.
		start() {
			for (const source of list()) {
				startWatching(source);
				sync(source.id).catch((error: unknown) => onError(source, error));
			}
		},
		close() {
			for (const id of [...watchers.keys()]) stopWatching(id);
		},
	};
};

export type Sources = ReturnType<typeof createSources>;
