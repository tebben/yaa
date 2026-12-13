import type { DatabaseSync } from "node:sqlite";
import {
	type Block,
	block,
	type DocumentFilter,
	type DocumentKind,
	type DocumentPatch,
	documentKind,
	type Facets,
	type KbDocument,
	facets as kbFacets,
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
	ocr_pages: z.string(),
	job_state: z.string().nullable(),
	job_error: z.string().nullable(),
});

const pageList = z.array(z.number().int());

// A document's status is its job's: none left means ready.
export const SELECT_DOCUMENT = `SELECT d.id, d.space, d.source, d.title, d.kind,
	d.source_uri, d.hash, d.bytes, d.pages, d.author, d.summary, d.language, d.date, d.changed_at,
	d.added_at, d.tags, d.ocr_pages, j.state AS job_state, j.error AS job_error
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
		hash: row.hash,
		bytes: row.bytes,
		pages: row.pages,
		author: row.author,
		summary: row.summary,
		language: row.language,
		date: row.date,
		changedAt: row.changed_at,
		addedAt: row.added_at,
		tags: z.array(z.string()).parse(JSON.parse(row.tags)),
		status:
			row.job_state === null
				? "ready"
				: row.job_state === "failed"
					? "failed"
					: "processing",
		error: row.job_error,
		waitingOcr: pageList.parse(JSON.parse(row.ocr_pages)).length,
	};
};

export type NewDocument = {
	space: string;
	source: number | null;
	title: string;
	// The user's title, or the file's name.
	titleBy: "user" | "name";
	kind: DocumentKind;
	sourceUri: string | null;
	hash: string;
	bytes: number;
	changedAt: number | null;
};

const idRow = z.object({ id: z.number() });
const hashRow = z.object({ hash: z.string() });
const countRow = z.object({ n: z.number() });
const ocrRow = z.object({ ocr_pages: z.string() });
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
		// The kinds, languages and tags these spaces' documents have, most
		// common first.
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
				tags: count("t.value", "documents d, json_each(d.tags) t"),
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
						`INSERT INTO documents (space, source, title, title_by, kind, source_uri, hash, bytes, changed_at, added_at)
						VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
					)
					.get(
						document.space,
						document.source,
						document.title,
						document.titleBy,
						document.kind,
						document.sourceUri,
						document.hash,
						document.bytes,
						document.changedAt,
						now(),
					),
			);
			return id;
		},
		// A file of a source changed: its new content, run again.
		replaceContent(id: number, hash: string, bytes: number, changedAt: number) {
			db.prepare(
				"UPDATE documents SET hash = ?, bytes = ?, changed_at = ? WHERE id = ?",
			).run(hash, bytes, changedAt, id);
		},
		// What extraction found; a title the user set is kept.
		setExtracted(
			id: number,
			found: {
				title: string | null;
				pages: number | null;
				author: string | null;
				date: number | null;
				scanned: readonly number[];
			},
			blocks: readonly Block[],
		) {
			inTransaction(db, () => {
				db.prepare(
					`UPDATE documents SET
					title_by = CASE WHEN title_by = 'user' OR ?1 IS NULL THEN title_by ELSE 'file' END,
					title = CASE WHEN title_by = 'user' THEN title ELSE coalesce(?1, title) END,
					pages = ?2, author = ?3,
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
		// user's; a date only when the document has none; tags join those it
		// has. `model` is the summary model that took part, if one did.
		setEnriched(id: number, found: Enrichment, model: string | null) {
			const current = get(id);
			if (current === undefined) throw new Error(`No document ${id}`);
			const tags = [...new Set([...current.tags, ...found.tags])];
			db.prepare(
				`UPDATE documents SET
				title_by = CASE WHEN ?1 IS NOT NULL AND (title_by IN ('name', 'enrich') OR (?5 IS NOT NULL AND title_by = 'file')) THEN 'enrich' ELSE title_by END,
				title = CASE WHEN title_by IN ('name', 'enrich') OR (?5 IS NOT NULL AND title_by = 'file') THEN coalesce(?1, title) ELSE title END,
				summary = ?2, language = ?3, date = coalesce(date, ?4), described_by = ?5,
				tags = ?7 WHERE id = ?6`,
			).run(
				found.title,
				found.summary,
				found.language,
				found.date,
				model,
				id,
				JSON.stringify(tags),
			);
		},
		// Adds tags to those the document has.
		addTags(id: number, tags: readonly string[]) {
			const current = get(id);
			if (current === undefined) throw new Error(`No document ${id}`);
			db.prepare("UPDATE documents SET tags = ? WHERE id = ?").run(
				JSON.stringify([...new Set([...current.tags, ...tags])]),
				id,
			);
		},
		// The ids of a space's documents.
		inSpace(space: string): number[] {
			return db
				.prepare("SELECT id FROM documents WHERE space = ? ORDER BY id")
				.all(space)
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
		update(patch: DocumentPatch) {
			inTransaction(db, () => {
				if (patch.title !== undefined) {
					db.prepare(
						"UPDATE documents SET title = ?, title_by = 'user' WHERE id = ?",
					).run(patch.title, patch.id);
				}
				if (patch.date !== undefined) {
					db.prepare("UPDATE documents SET date = ? WHERE id = ?").run(
						patch.date,
						patch.id,
					);
				}
				if (patch.tags !== undefined) {
					db.prepare("UPDATE documents SET tags = ? WHERE id = ?").run(
						JSON.stringify(patch.tags),
						patch.id,
					);
				}
				if (patch.space !== undefined) {
					db.prepare(
						"UPDATE documents SET space = ?, source = NULL WHERE id = ?",
					).run(patch.space, patch.id);
				}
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
