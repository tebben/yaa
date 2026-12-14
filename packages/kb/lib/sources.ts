import { type FSWatcher, watch } from "node:fs";
import { readdir, readFile, stat } from "node:fs/promises";
import { basename, extname, join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import {
	type DocumentKind,
	type FolderScan,
	type KbSource,
	type SourceFilter,
	type SourceItem,
	type SourcePage,
	type SourceTarget,
	sourceFilter,
	sourceKind,
	syncMode,
} from "@yaa/contracts/kb";
import * as z from "zod";
import type { Blobs } from "./blobs.ts";
import type { Details, DocumentStore } from "./documents.ts";
import { kindOf } from "./kinds.ts";

const sourceRow = z.object({
	id: z.number(),
	kind: sourceKind,
	path: z.string(),
	name: z.string(),
	space: z.string(),
	mode: syncMode,
	filter: z.string(),
	synced_at: z.number().nullable(),
	cursor: z.string().nullable(),
	error: z.string().nullable(),
	skipped: z.string(),
	documents: z.number(),
	deleted: z.number(),
});
const names = z.array(z.string());

const SELECT_SOURCE = `SELECT s.id, s.kind, s.path, s.name, s.space, s.mode, s.filter, s.synced_at,
	s.cursor, s.error, s.skipped, (SELECT count(*) FROM documents d WHERE d.source = s.id) AS documents,
	(SELECT count(*) FROM source_deleted x WHERE x.source = s.id) AS deleted
	FROM sources s`;

// Where a source reads, unique among sources: a folder's path, else
// "<kind>:<ref>".
const addressOf = ({ kind, ref }: SourceTarget) =>
	kind === "folder" ? ref : `${kind}:${ref}`;

// A source, and the cursor its next sync starts from.
const readSource = (
	raw: unknown,
): { source: KbSource; cursor: string | null } => {
	const row = sourceRow.parse(raw);
	return {
		source: {
			id: row.id,
			kind: row.kind,
			ref:
				row.kind === "folder" ? row.path : row.path.slice(row.kind.length + 1),
			name: row.name,
			space: row.space,
			mode: row.mode,
			filter: sourceFilter.parse(JSON.parse(row.filter)),
			documents: row.documents,
			syncedAt: row.synced_at,
			error: row.error,
			skipped: names.parse(JSON.parse(row.skipped)),
			deleted: row.deleted,
		},
		cursor: row.cursor,
	};
};

// Folders and files a sync skips: hidden ones and dependency folders.
const skipped = (name: string) =>
	name.startsWith(".") || name === "node_modules";

// A folder's files: those an extractor reads, by path, and the names of
// those none reads.
type FolderFiles = { files: string[]; unread: string[] };

const filesIn = async (
	dir: string,
	extensions: ReadonlySet<string>,
	subfolders: boolean,
): Promise<FolderFiles> => {
	const entries = await readdir(dir, { withFileTypes: true });
	const nested = await Promise.all(
		entries
			.filter((entry) => !skipped(entry.name))
			.map(async (entry): Promise<FolderFiles> => {
				const path = join(dir, entry.name);
				if (entry.isDirectory()) {
					return subfolders
						? filesIn(path, extensions, true)
						: { files: [], unread: [] };
				}
				if (!entry.isFile()) return { files: [], unread: [] };
				return kindOf(path, extensions) === undefined
					? { files: [], unread: [entry.name] }
					: { files: [path], unread: [] };
			}),
	);
	return {
		files: nested.flatMap((found) => found.files),
		unread: nested.flatMap((found) => found.unread),
	};
};

// What a folder holds before it is added (`kb.folder.scan`): its files an
// extractor reads, counted by extension, and the names of the others.
export const scanFolder = async (
	dir: string,
	subfolders: boolean,
	extensions: ReadonlySet<string>,
): Promise<FolderScan> => {
	const { files, unread } = await filesIn(dir, extensions, subfolders);
	const counted: Record<string, number> = {};
	for (const path of files) {
		const extension = extname(path).toLowerCase();
		counted[extension] = (counted[extension] ?? 0) + 1;
	}
	return { files: files.length, extensions: counted, skipped: unread };
};

// How long a watched folder stays quiet before it syncs: saving a file is
// often several writes.
const SETTLE_MS = 800;
// How often a watched source that is not a folder is asked again, and at
// most how long it waits after failures, each of which doubles the wait.
export const POLL_MS = 15 * 60_000;
const MAX_POLL_MS = 4 * 60 * 60_000;

// The kind of document an item of a source is.
const itemKind = (
	source: SourceTarget,
	item: SourceItem,
	extensions: ReadonlySet<string>,
): DocumentKind | undefined => {
	if (source.kind === "issues") return "issue";
	if (source.kind === "requests") return "request";
	if (source.kind === "messages") return "message";
	return item.content.type === "markdown"
		? "markdown"
		: kindOf(item.content.name, extensions);
};

const encoder = new TextEncoder();

// What a source's document is made from: where it came from, its title and
// how it is read, when it last changed, and what the source says of it.
type Found = {
	uri: string;
	fileName: string | null;
	title: string;
	titleBy: "name" | "source";
	kind: DocumentKind;
	changedAt: number | null;
	bytes(): Promise<Uint8Array>;
	date: number | null;
	author: string | null;
	tags: readonly string[];
	details: Details;
};

// Sources (docs/spec/16-knowledge-base.md, Sources). Once ingests what is
// there when added or synced; Watch also follows changes: a folder by its
// files, any other source by asking again every 15 minutes. A sync looks
// at a file or item again only when its modified time moved, and runs it
// again only when its content hash changed. A Watch folder's documents go
// when their files do; what went at any other source stays in the KB. What
// the user deleted is not added again. An issue or change request source
// reads what its filter keeps.
export const createSources = ({
	db,
	blobs,
	documents,
	queue,
	remove,
	fetch,
	extensions,
	now,
	onChange,
	onSynced,
	onError,
}: {
	db: DatabaseSync;
	blobs: Blobs;
	documents: DocumentStore;
	// Queues a document the source added or changed.
	queue(document: number, source: KbSource): void;
	// Deletes documents whose files went from a Watch folder.
	remove(ids: readonly number[]): void;
	// The items of a source that is not a folder that the filter keeps, from
	// the cursor on.
	fetch(
		target: SourceTarget,
		cursor: string | null,
		filter: SourceFilter,
	): Promise<SourcePage>;
	// The extensions plugins' extractors read.
	extensions(): ReadonlySet<string>;
	now: () => number;
	onChange(): void;
	onSynced(source: KbSource, queued: number): void;
	onError(source: KbSource, error: unknown): void;
}) => {
	const watchers = new Map<number, FSWatcher>();
	const isDeleted = (source: number, uri: string) =>
		db
			.prepare("SELECT 1 FROM source_deleted WHERE source = ? AND uri = ?")
			.get(source, uri) !== undefined;
	const timers = new Map<number, NodeJS.Timeout>();

	const read = (id: number) => {
		const row = db.prepare(`${SELECT_SOURCE} WHERE s.id = ?`).get(id);
		if (row === undefined) throw new Error(`No source ${id}`);
		return readSource(row);
	};
	const get = (id: number) => read(id).source;

	// Adds what is new, and runs again what changed; the number queued.
	// What the source says of a document it has, its tags and details, is
	// kept up to date even when its text did not change.
	const keep = async (source: KbSource, found: Found): Promise<number> => {
		if (isDeleted(source.id, found.uri)) return 0;
		const known = documents.bySource(source.id, found.uri);
		if (known !== undefined) {
			documents.setFromSource(known.id, found.tags, found.details);
		}
		if (
			known !== undefined &&
			found.changedAt !== null &&
			known.changedAt === found.changedAt
		) {
			return 0;
		}
		const bytes = await found.bytes();
		const hash = blobs.put(bytes);
		if (known === undefined) {
			queue(
				documents.add({
					space: source.space,
					source: source.id,
					title: found.title,
					titleBy: found.titleBy,
					kind: found.kind,
					sourceUri: found.uri,
					fileName: found.fileName,
					hash,
					bytes: bytes.length,
					changedAt: found.changedAt,
					date: found.date,
					author: found.author,
					tags: found.tags,
					details: found.details,
				}),
				source,
			);
			return 1;
		}
		documents.replaceContent(known.id, hash, bytes.length, found.changedAt);
		documents.retitle(known.id, found.title);
		if (known.hash === hash) return 0;
		if (!documents.hashUsed(known.hash)) blobs.remove(known.hash);
		queue(known.id, source);
		return 1;
	};

	// A Watch folder's documents whose files went go too.
	const syncFolder = async (source: KbSource): Promise<number> => {
		let queued = 0;
		const { files, unread } = await filesIn(
			source.ref,
			extensions(),
			source.filter.subfolders,
		);
		db.prepare("UPDATE sources SET skipped = ? WHERE id = ?").run(
			JSON.stringify(unread),
			source.id,
		);
		if (source.mode === "watch") {
			const there = new Set(files);
			remove(
				documents
					.ofSource(source.id)
					.filter(({ uri }) => !there.has(uri))
					.map(({ id }) => id),
			);
		}
		for (const path of files) {
			const kind = kindOf(path, extensions());
			if (kind === undefined) continue;
			const { mtimeMs } = await stat(path);
			queued += await keep(source, {
				uri: path,
				fileName: basename(path),
				title: basename(path),
				titleBy: "name",
				kind,
				changedAt: Math.floor(mtimeMs),
				bytes: () => readFile(path),
				date: null,
				author: null,
				tags: [],
				details: [],
			});
		}
		return queued;
	};

	// Asks the source for its items from where the last sync ended, page by
	// page; the cursor is kept after each page, so a failure resumes there.
	const syncItems = async (
		source: KbSource,
		from: string | null,
	): Promise<number> => {
		let queued = 0;
		let cursor = from;
		for (;;) {
			const page = await fetch(
				{ kind: source.kind, ref: source.ref },
				cursor,
				source.filter,
			);
			for (const item of page.items) {
				const kind = itemKind(source, item, extensions());
				if (kind === undefined) continue;
				const { content } = item;
				queued += await keep(source, {
					uri: item.url ?? `${addressOf(source)}/${item.key}`,
					fileName: content.type === "file" ? content.name : null,
					title: item.title,
					titleBy: "source",
					kind,
					changedAt: item.changedAt,
					bytes: async () =>
						content.type === "markdown"
							? encoder.encode(content.text)
							: Buffer.from(content.base64, "base64"),
					date: item.date,
					author: item.author,
					tags: item.tags,
					details: item.details,
				});
			}
			// A page that leaves the cursor where it was ends the sync too, so
			// a source cannot keep it asking for the same page.
			const moved = page.cursor !== cursor;
			cursor = page.cursor;
			db.prepare("UPDATE sources SET cursor = ? WHERE id = ?").run(
				cursor,
				source.id,
			);
			if (!page.more || !moved) return queued;
		}
	};

	const sync = async (id: number): Promise<number> => {
		const { source, cursor } = read(id);
		try {
			const queued =
				source.kind === "folder"
					? await syncFolder(source)
					: await syncItems(source, cursor);
			db.prepare(
				"UPDATE sources SET synced_at = ?, error = NULL WHERE id = ?",
			).run(now(), id);
			onChange();
			onSynced(get(id), queued);
			return queued;
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			db.prepare("UPDATE sources SET error = ? WHERE id = ?").run(message, id);
			onChange();
			throw error;
		}
	};

	// Asks a watched source again after `wait`, longer after each failure,
	// while it is still watched.
	const poll = (source: KbSource, wait: number) => {
		const timer = setTimeout(() => {
			const again = (next: number) => {
				if (timers.get(source.id) === timer) poll(source, next);
			};
			sync(source.id)
				.then(() => again(POLL_MS))
				.catch((error: unknown) => {
					onError(source, error);
					again(Math.min(wait * 2, MAX_POLL_MS));
				});
		}, wait);
		timer.unref();
		timers.set(source.id, timer);
	};

	const startWatching = (source: KbSource) => {
		if (source.mode !== "watch" || watchers.has(source.id)) return;
		if (source.kind !== "folder") {
			if (!timers.has(source.id)) poll(source, POLL_MS);
			return;
		}
		const watcher = watch(source.ref, { recursive: true }, () => {
			clearTimeout(timers.get(source.id));
			timers.set(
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
		clearTimeout(timers.get(id));
		timers.delete(id);
	};

	const list = (): KbSource[] =>
		db
			.prepare(`${SELECT_SOURCE} ORDER BY s.kind, s.name, s.path`)
			.all()
			.map((raw) => readSource(raw).source);

	return {
		list,
		sync,
		add(
			target: SourceTarget,
			name: string,
			space: string,
			mode: KbSource["mode"],
			filter: SourceFilter,
		): KbSource {
			const row = db
				.prepare(
					"INSERT INTO sources (kind, path, name, space, mode, filter) VALUES (?, ?, ?, ?, ?, ?) RETURNING id",
				)
				.get(
					target.kind,
					addressOf(target),
					name,
					space,
					mode,
					JSON.stringify(filter),
				);
			const source = get(z.object({ id: z.number() }).parse(row).id);
			startWatching(source);
			return source;
		},
		// A new filter, or a folder's new place, reads the source again from
		// its start.
		update(id: number, filter: SourceFilter, ref?: string) {
			const source = get(id);
			const path =
				ref === undefined ? undefined : addressOf({ kind: source.kind, ref });
			db.prepare(
				"UPDATE sources SET filter = ?, path = coalesce(?, path), cursor = NULL WHERE id = ?",
			).run(JSON.stringify(filter), path ?? null, id);
			if (path !== undefined) {
				stopWatching(id);
				startWatching(get(id));
			}
		},
		// The user deleted the source's item: its syncs no longer add it.
		forget(id: number, uri: string) {
			db.prepare(
				"INSERT OR IGNORE INTO source_deleted (source, uri) VALUES (?, ?)",
			).run(id, uri);
		},
		// Its syncs add what the user deleted again, from its start.
		restore(id: number) {
			get(id);
			db.prepare("DELETE FROM source_deleted WHERE source = ?").run(id);
			db.prepare("UPDATE sources SET cursor = NULL WHERE id = ?").run(id);
		},
		remove(id: number) {
			stopWatching(id);
			db.prepare("DELETE FROM sources WHERE id = ?").run(id);
		},
		// Watches the Watch sources, and syncs each once, at open. A
		// One-time source keeps what it added.
		start() {
			for (const source of list()) {
				if (source.mode !== "watch") continue;
				startWatching(source);
				sync(source.id).catch((error: unknown) => onError(source, error));
			}
		},
		close() {
			for (const id of new Set([...watchers.keys(), ...timers.keys()])) {
				stopWatching(id);
			}
		},
	};
};

export type Sources = ReturnType<typeof createSources>;
