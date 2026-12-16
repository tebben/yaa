import { type FSWatcher, watch } from "node:fs";
import { mkdir, readdir, readFile, rename, stat } from "node:fs/promises";
import { basename, extname, join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { type DriveFile, parseFolderRef } from "@yaa/contracts/files";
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
import type { SettledFile } from "./pipeline.ts";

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
	waiting: z.string(),
	documents: z.number(),
	deleted: z.number(),
});
const names = z.array(z.string());

const SELECT_SOURCE = `SELECT s.id, s.kind, s.path, s.name, s.space, s.mode, s.filter, s.synced_at,
	s.cursor, s.error, s.skipped, s.waiting, (SELECT count(*) FROM documents d WHERE d.source = s.id) AS documents,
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
			waiting: names.parse(JSON.parse(row.waiting)),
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

// A file of a folder, or of a drive's folder, a sync reads: where it is,
// its name, when its content last changed and what that content is now.
type StoredFile = {
	uri: string;
	path: string;
	name: string;
	changedAt: number;
	revision: string;
	read(): Promise<Uint8Array>;
};

// What a sync does with a file once its original is stored.
type Settle = { action: "move"; to: string } | { action: "trash" };

// A folder or a drive's folder: its files an extractor reads and the names
// of the others, and moving or trashing one while its content is still the
// one read; false when it changed since.
type FileStore = {
	list(): Promise<{ files: StoredFile[]; unread: string[] }>;
	settle(file: StoredFile, settle: Settle): Promise<boolean>;
};

// What files connectors do with a drive's folder, through core.
export type DriveFiles = {
	list(ref: string, subfolders: boolean): Promise<DriveFile[]>;
	read(ref: string, path: string): Promise<Uint8Array>;
	settle(
		ref: string,
		path: string,
		revision: string,
		settle: Settle,
	): Promise<boolean>;
};

const localFolder = (
	dir: string,
	subfolders: boolean,
	extensions: ReadonlySet<string>,
): FileStore => ({
	async list() {
		const { files, unread } = await filesIn(dir, extensions, subfolders);
		return {
			files: await Promise.all(
				files.map(async (path): Promise<StoredFile> => {
					const { mtimeMs } = await stat(path);
					return {
						uri: path,
						path,
						name: basename(path),
						changedAt: Math.floor(mtimeMs),
						revision: String(mtimeMs),
						read: () => readFile(path),
					};
				}),
			),
			unread,
		};
	},
	async settle(file, settle) {
		if (settle.action === "trash") {
			throw new Error("A folder on this computer can't trash its files");
		}
		if (String((await stat(file.path)).mtimeMs) !== file.revision) {
			return false;
		}
		const to = join(settle.to, file.name);
		if (
			await stat(to).then(
				() => true,
				() => false,
			)
		) {
			throw new Error(`${to} is there already`);
		}
		await mkdir(settle.to, { recursive: true });
		await rename(file.path, to);
		return true;
	},
});

const driveFolder = (
	ref: string,
	subfolders: boolean,
	extensions: ReadonlySet<string>,
	drive: DriveFiles,
): FileStore => {
	const { connector } = parseFolderRef(ref);
	return {
		async list() {
			const found = await drive.list(ref, subfolders);
			const readable = found.filter(
				(file) => kindOf(file.name, extensions) !== undefined,
			);
			return {
				files: readable.map((file) => ({
					// Keyed by the drive's id, which stays when the file moves.
					uri: `files:${connector}/${file.id}`,
					path: file.path,
					name: file.name,
					changedAt: file.changedAt,
					revision: file.revision,
					read: () => drive.read(ref, file.path),
				})),
				unread: found
					.filter((file) => !readable.includes(file))
					.map((file) => file.name),
			};
		},
		settle: (file, settle) =>
			drive.settle(ref, file.path, file.revision, settle),
	};
};

// Whether a file is inside a folder, such as the one files move to.
const inside = (path: string, folder: string) =>
	path.startsWith(folder.endsWith("/") ? folder : `${folder}/`);

// The files changed in the last `unchangedFor` minutes, which wait.
const waitingOf = (
	files: readonly StoredFile[],
	unchangedFor: number,
	at: number,
) =>
	unchangedFor === 0
		? []
		: files.filter((file) => at - file.changedAt < unchangedFor * 60_000);

// What a folder holds before it is added (`kb.folder.scan`): its files an
// extractor reads, counted by extension, the names of the others and of
// those changed too recently to be read yet.
const scanned = async (
	store: FileStore,
	unchangedFor: number,
	at: number,
): Promise<FolderScan> => {
	const { files, unread } = await store.list();
	const counted: Record<string, number> = {};
	for (const { name } of files) {
		const extension = extname(name).toLowerCase();
		counted[extension] = (counted[extension] ?? 0) + 1;
	}
	return {
		files: files.length,
		extensions: counted,
		skipped: unread,
		waiting: waitingOf(files, unchangedFor, at).map((file) => file.name),
	};
};

// How long a watched folder stays quiet before it syncs: saving a file is
// often several writes.
const SETTLE_MS = 800;
// How often a watched source that is not a folder is asked again, and at
// most how long it waits after failures, each of which doubles the wait.
export const POLL_MS = 15 * 60_000;
// How long after a waiting file is ready its source syncs again.
const WAKE_MARGIN_MS = 5_000;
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
// when their files do, but those whose files it moved or trashed; what
// went at any other source stays in the KB. What the user deleted is not
// added again. An issue or change request source reads what its filter
// keeps. A folder or drive folder that moves or trashes its files after
// ingest reads a file once it stayed unchanged for the filter's minutes,
// skips one whose content it has already, and settles each once its
// original is stored, only while the file is still what it read.
export const createSources = ({
	db,
	blobs,
	documents,
	queue,
	remove,
	fetch,
	drive,
	extensions,
	now,
	onChange,
	onSynced,
	onSettled,
	hold,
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
	drive: DriveFiles;
	// The extensions plugins' extractors read.
	extensions(): ReadonlySet<string>;
	now: () => number;
	onChange(): void;
	onSynced(source: KbSource, queued: number): void;
	// What a sync did with a file after ingest.
	onSettled(source: KbSource, file: SettledFile): void;
	// Keeps the source's batch open while it syncs, until the returned
	// function is called.
	hold(source: KbSource): () => void;
	onError(source: KbSource, error: unknown): void;
}) => {
	const watchers = new Map<number, FSWatcher>();
	const isDeleted = (source: number, uri: string) =>
		db
			.prepare("SELECT 1 FROM source_deleted WHERE source = ? AND uri = ?")
			.get(source, uri) !== undefined;
	const timers = new Map<number, NodeJS.Timeout>();
	// Syncs again when a watched source's first waiting file is ready.
	const wakes = new Map<number, NodeJS.Timeout>();
	const wakeFor = (source: KbSource, waiting: readonly StoredFile[]) => {
		clearTimeout(wakes.get(source.id));
		wakes.delete(source.id);
		if (waiting.length === 0) return;
		const ready =
			Math.min(...waiting.map((file) => file.changedAt)) +
			source.filter.unchangedFor * 60_000;
		const wake = setTimeout(
			() => {
				wakes.delete(source.id);
				sync(source.id).catch((error: unknown) => onError(source, error));
			},
			Math.max(ready - now(), 0) + WAKE_MARGIN_MS,
		);
		wake.unref();
		wakes.set(source.id, wake);
	};

	const read = (id: number) => {
		const row = db.prepare(`${SELECT_SOURCE} WHERE s.id = ?`).get(id);
		if (row === undefined) throw new Error(`No source ${id}`);
		return readSource(row);
	};
	const get = (id: number) => read(id).source;

	// Adds what is new, and runs again what changed: whether it queued it,
	// and the document that has its content now, if any. What the source
	// says of a document it has, its tags and details, is kept up to date
	// even when its text did not change. A source that settles its files
	// adds no second document of content it has: a note a sync tool put
	// back after it moved is the same note.
	const keep = async (
		source: KbSource,
		found: Found,
	): Promise<{ queued: number; stored: number | null }> => {
		if (isDeleted(source.id, found.uri)) return { queued: 0, stored: null };
		const known = documents.bySource(source.id, found.uri);
		if (known !== undefined) {
			documents.setFromSource(known.id, found.tags, found.details);
		}
		if (
			known !== undefined &&
			found.changedAt !== null &&
			known.changedAt === found.changedAt
		) {
			return { queued: 0, stored: known.id };
		}
		const bytes = await found.bytes();
		const hash = blobs.put(bytes);
		if (known === undefined && source.filter.afterIngest.action !== "keep") {
			const same = documents.withContent(source.id, hash);
			if (same !== undefined) return { queued: 0, stored: same };
		}
		if (known === undefined) {
			const id = documents.add({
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
			});
			queue(id, source);
			return { queued: 1, stored: id };
		}
		documents.replaceContent(known.id, hash, bytes.length, found.changedAt);
		documents.retitle(known.id, found.title);
		if (known.hash === hash) return { queued: 0, stored: known.id };
		if (!documents.hashUsed(known.hash)) blobs.remove(known.hash);
		queue(known.id, source);
		return { queued: 1, stored: known.id };
	};

	const storeOf = (source: SourceTarget, filter: SourceFilter): FileStore =>
		source.kind === "folder"
			? localFolder(source.ref, filter.subfolders, extensions())
			: driveFolder(source.ref, filter.subfolders, extensions(), drive);

	// Moves or trashes a file whose original is stored, and says so on the
	// sync's batch.
	const settle = async (
		source: KbSource,
		store: FileStore,
		file: StoredFile,
		document: number,
		how: Settle,
	) => {
		const report = (outcome: SettledFile["outcome"], text: string) =>
			onSettled(source, { name: file.name, outcome, text });
		try {
			if (!(await store.settle(file, how))) {
				report("changed", "Changed: read again next sync");
				return;
			}
		} catch (error) {
			report("failed", error instanceof Error ? error.message : String(error));
			return;
		}
		documents.setSettled(document, {
			action: how.action === "move" ? "moved" : "trashed",
			to: how.action === "move" ? how.to : null,
			at: now(),
		});
		if (how.action === "move") report("moved", `Moved to ${how.to}`);
		else report("trashed", "Moved to the trash");
	};

	// A Watch folder's documents whose files went go too. Files that wait
	// to stay unchanged are kept by name, and a watched source syncs again
	// when the first is ready.
	const syncFiles = async (source: KbSource): Promise<number> => {
		const store = storeOf(source, source.filter);
		const how = source.filter.afterIngest;
		const listed = await store.list();
		const files =
			how.action === "move"
				? listed.files.filter((file) => !inside(file.path, how.to))
				: listed.files;
		const at = now();
		const waiting =
			how.action === "keep"
				? []
				: waitingOf(files, source.filter.unchangedFor, at);
		db.prepare("UPDATE sources SET skipped = ?, waiting = ? WHERE id = ?").run(
			JSON.stringify(listed.unread),
			JSON.stringify(waiting.map((file) => file.name)),
			source.id,
		);
		if (source.mode === "watch") {
			const there = new Set(files.map((file) => file.uri));
			remove(
				documents
					.ofSource(source.id)
					.filter(({ uri }) => !there.has(uri))
					.map(({ id }) => id),
			);
			wakeFor(source, waiting);
		}
		let queued = 0;
		for (const file of files) {
			if (waiting.includes(file)) continue;
			const kind = kindOf(file.name, extensions());
			if (kind === undefined) continue;
			const kept = await keep(source, {
				uri: file.uri,
				fileName: file.name,
				title: file.name,
				titleBy: "name",
				kind,
				changedAt: file.changedAt,
				bytes: file.read,
				date: null,
				author: null,
				tags: [],
				details: [],
			});
			queued += kept.queued;
			if (how.action !== "keep" && kept.stored !== null) {
				await settle(source, store, file, kept.stored, how);
			}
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
				const kept = await keep(source, {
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
				queued += kept.queued;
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
		const release = hold(source);
		try {
			const queued =
				source.kind === "folder" || source.kind === "files"
					? await syncFiles(source)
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
		} finally {
			release();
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
		clearTimeout(wakes.get(id));
		wakes.delete(id);
	};

	// A folder on this computer moves its files after ingest but can't
	// trash them.
	const check = (kind: SourceTarget["kind"], filter: SourceFilter) => {
		if (kind === "folder" && filter.afterIngest.action === "trash") {
			throw new Error("A folder on this computer can't trash its files");
		}
	};

	const list = (): KbSource[] =>
		db
			.prepare(`${SELECT_SOURCE} ORDER BY s.kind, s.name, s.path`)
			.all()
			.map((raw) => readSource(raw).source);

	return {
		list,
		sync,
		scan: (target: SourceTarget, subfolders: boolean, unchangedFor: number) =>
			scanned(
				storeOf(target, sourceFilter.parse({ subfolders })),
				unchangedFor,
				now(),
			),
		add(
			target: SourceTarget,
			name: string,
			space: string,
			mode: KbSource["mode"],
			filter: SourceFilter,
		): KbSource {
			check(target.kind, filter);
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
			check(source.kind, filter);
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
			for (const id of new Set([
				...watchers.keys(),
				...timers.keys(),
				...wakes.keys(),
			])) {
				stopWatching(id);
			}
		},
	};
};

export type Sources = ReturnType<typeof createSources>;
