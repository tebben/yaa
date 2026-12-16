import type { DatabaseSync } from "node:sqlite";
import {
	type Block,
	block,
	type DocumentFilter,
	type DocumentKind,
	type DocumentPatch,
	documentKind,
	documentTag,
	type Facets,
	type KbDocument,
	facets as kbFacets,
	type TagOrigin,
} from "@yaa/contracts/kb";
import { inTransaction } from "@yaa/core/storage";
import * as z from "zod";
import type { Enrichment } from "./enrich.ts";
import { filterSql } from "./filter.ts";

const documentRow = z.object({
	id: z.number(),
	space: z.string(),
	source: z.number().nullable(),
	title: z.string(),
	kind: documentKind,
	source_uri: z.string().nullable(),
	file_name: z.string().nullable(),
	hash: z.string(),
	bytes: z.number(),
	pages: z.number().nullable(),
	author: z.string().nullable(),
	summary: z.string().nullable(),
	language: z.string().nullable(),
	date: z.number().nullable(),
	changed_at: z.number().nullable(),
	added_at: z.number(),
	tags: z.string(),
	meta: z.string(),
	suggested_tags: z.string(),
	ocr_pages: z.string(),
	job_state: z.string().nullable(),
	job_error: z.string().nullable(),
});

const pageList = z.array(z.number().int());
const tagList = z.array(z.string());
const documentTags = z.array(documentTag);
export type Details = [string, string][];
export type Settled = NonNullable<KbDocument["settled"]>;
const pairs = z.array(z.tuple([z.string(), z.string()])).default([]);
// What `meta` keeps: what the document's source says of it beyond its text,
// what its file says of itself, and where its source put the file after
// ingest.
const meta = z.object({
	details: pairs,
	properties: pairs,
	settled: z
		.object({
			action: z.enum(["moved", "trashed"]),
			to: z.string().nullable(),
			at: z.number(),
		})
		.nullable()
		.default(null),
});

// A document's status is its job's: none left means ready.
export const SELECT_DOCUMENT = `SELECT d.id, d.space, d.source, d.title, d.kind,
	d.source_uri, d.file_name, d.hash, d.bytes, d.pages, d.author, d.summary, d.language, d.date, d.changed_at,
	d.added_at, d.meta, d.suggested_tags, d.ocr_pages, j.state AS job_state, j.error AS job_error,
	(SELECT coalesce(json_group_array(json_object('name', tag, 'origin', origin)), '[]')
		FROM (SELECT tag, origin FROM document_tags WHERE document = d.id ORDER BY tag)) AS tags
	FROM documents d LEFT JOIN jobs j ON j.document = d.id`;

export const toDocument = (raw: unknown): KbDocument => {
	const row = documentRow.parse(raw);
	return {
		id: row.id,
		space: row.space,
		source: row.source,
		title: row.title,
		kind: row.kind,
		sourceUri: row.source_uri,
		fileName: row.file_name,
		hash: row.hash,
		bytes: row.bytes,
		pages: row.pages,
		author: row.author,
		summary: row.summary,
		language: row.language,
		date: row.date,
		changedAt: row.changed_at,
		addedAt: row.added_at,
		tags: documentTags.parse(JSON.parse(row.tags)),
		suggestedTags: tagList.parse(JSON.parse(row.suggested_tags)),
		status:
			row.job_state === null
				? "ready"
				: row.job_state === "failed"
					? "failed"
					: "processing",
		error: row.job_error,
		waitingOcr: pageList.parse(JSON.parse(row.ocr_pages)).length,
		...meta.parse(JSON.parse(row.meta)),
	};
};

export type NewDocument = {
	space: string;
	source: number | null;
	title: string;
	// The user's title, the file's name, or the title a source gave, which
	// only the source or the user changes.
	titleBy: "user" | "name" | "source";
	kind: DocumentKind;
	sourceUri: string | null;
	// The name of the file it is made from; null for text.
	fileName: string | null;
	hash: string;
	bytes: number;
	changedAt: number | null;
	// What a source says of it; extraction and enrichment fill in what it
	// does not.
	date: number | null;
	author: string | null;
	// Its source's tags.
	tags: readonly string[];
	details: Details;
};

const idRow = z.object({ id: z.number() });
const placeholders = (values: readonly unknown[]) =>
	values.map(() => "?").join(", ");
const hashRow = z.object({ hash: z.string() });
const countRow = z.object({ n: z.number() });
const ocrRow = z.object({ ocr_pages: z.string() });
const chunkRow = z.object({
	id: z.number(),
	ord: z.number(),
	heading_path: z.string(),
	text: z.string(),
	context: z.string(),
	page_from: z.number().nullable(),
	page_to: z.number().nullable(),
});
const blockRow = z.object({
	type: z.string(),
	level: z.number(),
	text: z.string(),
	page: z.number().nullable(),
});

export const createDocumentStore = (db: DatabaseSync, now: () => number) => {
	const get = (id: number): KbDocument | undefined => {
		const row = db.prepare(`${SELECT_DOCUMENT} WHERE d.id = ?`).get(id);
		return row === undefined ? undefined : toDocument(row);
	};
	// The document's tags from this origin become these; a tag it has from
	// another origin keeps that one.
	const setTags = (id: number, origin: TagOrigin, tags: readonly string[]) => {
		inTransaction(db, () => {
			db.prepare(
				"DELETE FROM document_tags WHERE document = ? AND origin = ?",
			).run(id, origin);
			const insert = db.prepare(
				"INSERT OR IGNORE INTO document_tags (document, tag, origin) VALUES (?, ?, ?)",
			);
			for (const tag of tags) insert.run(id, tag, origin);
		});
	};
	const readBlocks = (id: number): Block[] =>
		db
			.prepare(
				"SELECT type, level, text, page FROM blocks WHERE document = ? ORDER BY ord",
			)
			.all(id)
			.map((raw) => block.parse(blockRow.parse(raw)));
	return {
		get,
		require(id: number): KbDocument {
			const found = get(id);
			if (found === undefined) throw new Error(`No document ${id}`);
			return found;
		},
		// A space's documents that the filter keeps, newest first, and how
		// many it keeps in all.
		list(space: string, filter: DocumentFilter, offset: number, limit: number) {
			const { sql, params } = filterSql(filter);
			const documents = db
				.prepare(
					`${SELECT_DOCUMENT} WHERE d.space = ? ${sql} ORDER BY d.added_at DESC, d.id DESC LIMIT ? OFFSET ?`,
				)
				.all(space, ...params, limit, offset)
				.map(toDocument);
			const { n } = countRow.parse(
				db
					.prepare(
						`SELECT count(*) AS n FROM documents d WHERE d.space = ? ${sql}`,
					)
					.get(space, ...params),
			);
			return { documents, total: n };
		},
		// The kinds, languages, tags and sources these spaces' documents have,
		// most common first.
		facets(spaces: readonly string[]): Facets {
			const inSpaces = `d.space IN (${spaces.map(() => "?").join(", ")})`;
			const count = (column: string, from: string): unknown[] =>
				spaces.length === 0
					? []
					: db
							.prepare(
								`SELECT ${column} AS value, count(DISTINCT d.id) AS documents FROM ${from}
								WHERE ${inSpaces} AND ${column} IS NOT NULL
								GROUP BY value ORDER BY documents DESC, value`,
							)
							.all(...spaces);
			return kbFacets.parse({
				kinds: count("d.kind", "documents d"),
				languages: count("d.language", "documents d"),
				tags: count(
					"t.tag",
					"documents d JOIN document_tags t ON t.document = d.id",
				),
				sources: count("d.source", "documents d"),
			});
		},
		// Every tag a space's documents have, most common first: what its
		// summary model picks from.
		tagsIn(space: string): string[] {
			return db
				.prepare(
					`SELECT t.tag AS value FROM document_tags t JOIN documents d ON d.id = t.document
					WHERE d.space = ? GROUP BY t.tag ORDER BY count(*) DESC, t.tag`,
				)
				.all(space)
				.map((raw) => z.object({ value: z.string() }).parse(raw).value);
		},
		// The new tags suggested for at least `least` of a space's documents,
		// with how many each was suggested for, most first.
		suggestions(space: string, least: number) {
			return db
				.prepare(
					`SELECT t.value AS value, count(*) AS documents
					FROM documents d, json_each(d.suggested_tags) t WHERE d.space = ?
					GROUP BY t.value HAVING count(*) >= ? ORDER BY documents DESC, value`,
				)
				.all(space, least)
				.map((raw) =>
					z.object({ value: z.string(), documents: z.number() }).parse(raw),
				);
		},
		// The tag is no longer suggested in the space; where it was, the
		// documents get it, as the model's, when `accepted`.
		settleSuggestion(space: string, tag: string, accepted: boolean) {
			const suggested = `SELECT id FROM documents WHERE space = ?1
				AND EXISTS (SELECT 1 FROM json_each(suggested_tags) WHERE value = ?2)`;
			inTransaction(db, () => {
				if (accepted) {
					db.prepare(
						`INSERT OR IGNORE INTO document_tags (document, tag, origin)
						SELECT id, ?2, 'model' FROM (${suggested})`,
					).run(space, tag);
				}
				db.prepare(
					`UPDATE documents SET suggested_tags = (
						SELECT coalesce(json_group_array(value), '[]') FROM json_each(suggested_tags) WHERE value != ?2
					) WHERE id IN (${suggested})`,
				).run(space, tag);
			});
		},
		// The document a folder source keeps for this file, if any.
		bySource(source: number, uri: string): KbDocument | undefined {
			const row = db
				.prepare(`${SELECT_DOCUMENT} WHERE d.source = ? AND d.source_uri = ?`)
				.get(source, uri);
			return row === undefined ? undefined : toDocument(row);
		},
		add(document: NewDocument): number {
			const { id } = idRow.parse(
				db
					.prepare(
						`INSERT INTO documents (space, source, title, title_by, kind, source_uri, file_name, hash, bytes, changed_at, date, author, meta, added_at)
						VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
					)
					.get(
						document.space,
						document.source,
						document.title,
						document.titleBy,
						document.kind,
						document.sourceUri,
						document.fileName,
						document.hash,
						document.bytes,
						document.changedAt,
						document.date,
						document.author,
						JSON.stringify({ details: document.details }),
						now(),
					),
			);
			setTags(id, "source", document.tags);
			return id;
		},
		// What its source says of it now: its tags and details.
		setFromSource(id: number, tags: readonly string[], details: Details) {
			setTags(id, "source", tags);
			db.prepare(
				"UPDATE documents SET meta = json_set(meta, '$.details', json(?)) WHERE id = ?",
			).run(JSON.stringify(details), id);
		},
		// Its source moved or trashed the file it was made from.
		setSettled(id: number, settled: Settled) {
			db.prepare(
				"UPDATE documents SET meta = json_set(meta, '$.settled', json(?)) WHERE id = ?",
			).run(JSON.stringify(settled), id);
		},
		// The source's document made from this content, if it has one.
		withContent(source: number, hash: string): number | undefined {
			const row = db
				.prepare("SELECT id FROM documents WHERE source = ? AND hash = ?")
				.get(source, hash);
			return row === undefined ? undefined : idRow.parse(row).id;
		},
		// A file of a source changed: its new content, run again.
		replaceContent(
			id: number,
			hash: string,
			bytes: number,
			changedAt: number | null,
		) {
			db.prepare(
				"UPDATE documents SET hash = ?, bytes = ?, changed_at = ? WHERE id = ?",
			).run(hash, bytes, changedAt, id);
		},
		// The title a source gives now, unless the user named it.
		retitle(id: number, title: string) {
			db.prepare(
				"UPDATE documents SET title = ? WHERE id = ? AND title_by = 'source'",
			).run(title, id);
		},
		// What extraction found; a title the user set or a source gave is
		// kept, as is the author a source named when the file names none. The
		// file's own tags and properties, such as a note's front matter,
		// replace those it gave before.
		setExtracted(
			id: number,
			found: {
				title: string | null;
				pages: number | null;
				author: string | null;
				date: number | null;
				scanned: readonly number[];
				tags: readonly string[];
				properties: Details;
			},
			blocks: readonly Block[],
		) {
			setTags(id, "file", found.tags);
			db.prepare(
				"UPDATE documents SET meta = json_set(meta, '$.properties', json(?)) WHERE id = ?",
			).run(JSON.stringify(found.properties), id);
			inTransaction(db, () => {
				db.prepare(
					`UPDATE documents SET
					title_by = CASE WHEN title_by IN ('user', 'source') OR ?1 IS NULL THEN title_by ELSE 'file' END,
					title = CASE WHEN title_by IN ('user', 'source') THEN title ELSE coalesce(?1, title) END,
					pages = ?2, author = coalesce(?3, author),
					date = coalesce(date, ?4), ocr_pages = ?5 WHERE id = ?6`,
				).run(
					found.title,
					found.pages,
					found.author,
					found.date,
					JSON.stringify(found.scanned),
					id,
				);
				db.prepare("DELETE FROM blocks WHERE document = ?").run(id);
				const insert = db.prepare(
					"INSERT INTO blocks (document, ord, type, level, text, page) VALUES (?, ?, ?, ?, ?, ?)",
				);
				blocks.forEach((b, ord) => {
					insert.run(id, ord, b.type, b.level, b.text, b.page);
				});
			});
		},
		// What enrichment found. The rules' title is taken over the file's name
		// or an earlier enrichment's, a summary model's over any but the
		// user's; the summary unless the user wrote it; a date only when the
		// document has none. `model` is the
		// summary model that took part, if one did: its tags replace those it
		// gave before, and its suggestions the earlier ones.
		setEnriched(id: number, found: Enrichment, model: string | null) {
			if (model !== null) setTags(id, "model", found.tags);
			db.prepare(
				`UPDATE documents SET
				title_by = CASE WHEN ?1 IS NOT NULL AND (title_by IN ('name', 'enrich') OR (?5 IS NOT NULL AND title_by = 'file')) THEN 'enrich' ELSE title_by END,
				title = CASE WHEN title_by IN ('name', 'enrich') OR (?5 IS NOT NULL AND title_by = 'file') THEN coalesce(?1, title) ELSE title END,
				summary = CASE WHEN summary_by = 'user' THEN summary ELSE ?2 END, language = ?3, date = coalesce(date, ?4), described_by = ?5,
				suggested_tags = CASE WHEN ?5 IS NULL THEN suggested_tags ELSE ?7 END
				WHERE id = ?6`,
			).run(
				found.title,
				found.summary,
				found.language,
				found.date,
				model,
				id,
				JSON.stringify(found.suggested),
			);
		},
		// The ids of a space's documents that the filter keeps.
		matching(space: string, filter: DocumentFilter): number[] {
			const { sql, params } = filterSql(filter);
			return db
				.prepare(
					`SELECT d.id FROM documents d WHERE d.space = ? ${sql} ORDER BY d.id`,
				)
				.all(space, ...params)
				.map((raw) => idRow.parse(raw).id);
		},
		// Adds the tag, as the user's, to these documents, or takes it off.
		tag(ids: readonly number[], tag: string, add: boolean) {
			inTransaction(db, () => {
				const statement = add
					? db.prepare(
							"INSERT OR IGNORE INTO document_tags (document, tag, origin) VALUES (?, ?, 'user')",
						)
					: db.prepare(
							"DELETE FROM document_tags WHERE document = ? AND tag = ?",
						);
				for (const id of ids) statement.run(id, tag);
			});
		},
		// Takes the tags from these origins off a space's documents.
		untag(space: string, origins: readonly TagOrigin[]) {
			db.prepare(
				`DELETE FROM document_tags WHERE document IN (SELECT id FROM documents WHERE space = ?) AND origin IN (${placeholders(origins)})`,
			).run(space, ...origins);
		},
		// The ids of a space's documents.
		inSpace(space: string): number[] {
			return db
				.prepare("SELECT id FROM documents WHERE space = ? ORDER BY id")
				.all(space)
				.map((raw) => idRow.parse(raw).id);
		},
		// The name of the file it was made from; null for text.
		fileName(id: number): string | null {
			return z
				.object({ file_name: z.string().nullable() })
				.parse(
					db.prepare("SELECT file_name FROM documents WHERE id = ?").get(id),
				).file_name;
		},
		// A source's documents whose files it has not moved or trashed, and
		// where each came from.
		ofSource(source: number): { id: number; uri: string }[] {
			return db
				.prepare(
					"SELECT id, source_uri AS uri FROM documents WHERE source = ? AND source_uri IS NOT NULL AND json_extract(meta, '$.settled') IS NULL",
				)
				.all(source)
				.map((raw) => z.object({ id: z.number(), uri: z.string() }).parse(raw));
		},
		// The documents a source added, but those the user retitled.
		fromSource(source: number): number[] {
			return db
				.prepare(
					"SELECT id FROM documents WHERE source = ? AND title_by != 'user' ORDER BY id",
				)
				.all(source)
				.map((raw) => idRow.parse(raw).id);
		},
		// A space's documents this summary model has not described yet.
		undescribed(model: string, space: string): number[] {
			return db
				.prepare(
					"SELECT id FROM documents WHERE space = ? AND described_by IS NOT ? ORDER BY id",
				)
				.all(space, model)
				.map((raw) => idRow.parse(raw).id);
		},
		// The pages that wait for OCR.
		ocrPages(id: number): number[] {
			const row = ocrRow.parse(
				db.prepare("SELECT ocr_pages FROM documents WHERE id = ?").get(id),
			);
			return pageList.parse(JSON.parse(row.ocr_pages));
		},
		// A space's documents with pages that wait for OCR.
		waitingOcr(space: string): number[] {
			return db
				.prepare(
					"SELECT id FROM documents WHERE space = ? AND ocr_pages != '[]'",
				)
				.all(space)
				.map((raw) => idRow.parse(raw).id);
		},
		// What OCR read on a page: its blocks join the document's in page
		// order, and the page waits no longer.
		addPage(id: number, page: number, blocks: readonly Block[]) {
			const merged = [
				...readBlocks(id).filter((b) => b.page !== page),
				...blocks.map((b) => ({ ...b, page })),
			].sort((a, b) => (a.page ?? 0) - (b.page ?? 0));
			inTransaction(db, () => {
				db.prepare("DELETE FROM blocks WHERE document = ?").run(id);
				const insert = db.prepare(
					"INSERT INTO blocks (document, ord, type, level, text, page) VALUES (?, ?, ?, ?, ?, ?)",
				);
				merged.forEach((b, ord) => {
					insert.run(id, ord, b.type, b.level, b.text, b.page);
				});
				db.prepare(
					`UPDATE documents SET ocr_pages = (
						SELECT coalesce(json_group_array(value), '[]') FROM json_each(ocr_pages) WHERE value != ?
					) WHERE id = ?`,
				).run(page, id);
			});
		},
		blocks: readBlocks,
		// Its passages in order, each with its chunk's id.
		chunks(id: number) {
			return db
				.prepare(
					`SELECT id, ord, heading_path, text, context, page_from, page_to
					FROM chunks WHERE document = ? ORDER BY ord`,
				)
				.all(id)
				.map((raw) => {
					const row = chunkRow.parse(raw);
					return {
						id: row.id,
						ord: row.ord,
						headingPath: tagList.parse(JSON.parse(row.heading_path)),
						text: row.text,
						context: row.context,
						pageFrom: row.page_from,
						pageTo: row.page_to,
					};
				});
		},
		// A space's documents added by hand before this time; a source keeps
		// its own.
		addedBefore(space: string, time: number): number[] {
			return db
				.prepare(
					"SELECT id FROM documents WHERE space = ? AND source IS NULL AND added_at < ? ORDER BY id",
				)
				.all(space, time)
				.map((raw) => idRow.parse(raw).id);
		},
		update(patch: DocumentPatch) {
			inTransaction(db, () => {
				if (patch.title !== undefined) {
					db.prepare(
						"UPDATE documents SET title = ?, title_by = 'user' WHERE id = ?",
					).run(patch.title, patch.id);
				}
				// A null summary hands it back to enrichment, to write again.
				if (patch.summary === null) {
					db.prepare(
						"UPDATE documents SET summary_by = 'enrich' WHERE id = ?",
					).run(patch.id);
				} else if (patch.summary !== undefined) {
					db.prepare(
						"UPDATE documents SET summary = ?, summary_by = 'user' WHERE id = ?",
					).run(patch.summary, patch.id);
				}
				if (patch.date !== undefined) {
					db.prepare("UPDATE documents SET date = ? WHERE id = ?").run(
						patch.date,
						patch.id,
					);
				}
				if (patch.tags !== undefined) {
					db.prepare(
						`DELETE FROM document_tags WHERE document = ? AND tag NOT IN (${placeholders(patch.tags)})`,
					).run(patch.id, ...patch.tags);
					const insert = db.prepare(
						"INSERT OR IGNORE INTO document_tags (document, tag, origin) VALUES (?, ?, 'user')",
					);
					for (const tag of patch.tags) insert.run(patch.id, tag);
				}
			});
		},
		// Moves documents to another space; they leave their source.
		move(ids: readonly number[], space: string) {
			inTransaction(db, () => {
				const statement = db.prepare(
					"UPDATE documents SET space = ?, source = NULL WHERE id = ?",
				);
				for (const id of ids) statement.run(space, id);
			});
		},
		// Deletes the document; returns its hash when no other document uses
		// the blob any more.
		remove(id: number): string | undefined {
			const found = get(id);
			if (found === undefined) return undefined;
			db.prepare("DELETE FROM documents WHERE id = ?").run(id);
			const other = db
				.prepare("SELECT hash FROM documents WHERE hash = ? LIMIT 1")
				.get(found.hash);
			return other === undefined ? found.hash : undefined;
		},
		hashUsed: (hash: string) =>
			hashRow.safeParse(
				db
					.prepare("SELECT hash FROM documents WHERE hash = ? LIMIT 1")
					.get(hash),
			).success,
	};
};

export type DocumentStore = ReturnType<typeof createDocumentStore>;
