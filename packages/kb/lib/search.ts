import type { DatabaseSync } from "node:sqlite";
import type {
	DocumentKind,
	FactHit,
	Passage,
	SearchResult,
} from "@yaa/contracts/kb";
import { documentKind } from "@yaa/contracts/kb";
import * as z from "zod";
import { FACT_COLUMNS, toFact } from "./facts.ts";
import {
	cropMarked,
	MARK_CLOSE,
	MARK_OPEN,
	matchExpression,
	parseMarks,
	queryTerms,
} from "./query.ts";

const SNIPPET_LENGTH = 320;
const NEIGHBOUR_LENGTH = 240;
const FACT_LIMIT = 5;

const passageRow = z.object({
	chunk: z.number(),
	ord: z.number(),
	document: z.number(),
	title: z.string(),
	kind: documentKind,
	space: z.string(),
	date: z.number().nullable(),
	source_uri: z.string().nullable(),
	heading_path: z.string(),
	page_from: z.number().nullable(),
	page_to: z.number().nullable(),
	marked: z.string(),
	score: z.number(),
});

const factHitRow = z.object({
	title_marked: z.string(),
	body_marked: z.string(),
});

const textRow = z.object({ text: z.string() });

const placeholders = (values: readonly unknown[]) =>
	values.map(() => "?").join(", ");

const cut = (text: string, length: number, fromEnd: boolean): string => {
	if (text.length <= length) return text;
	return fromEnd ? `…${text.slice(-length)}` : `${text.slice(0, length)}…`;
};

export type SearchOptions = {
	query: string;
	spaces: readonly string[];
	kinds: readonly DocumentKind[] | undefined;
	limit: number;
};

// Keyword search: facts first, then passages by BM25 over the chunks'
// title, heading path and text, filtered by space and kind in SQL before
// ranking (docs/spec/16-knowledge-base.md, Search). All words must match;
// when none does, any may.
export const searchKeywords = (
	db: DatabaseSync,
	{ query, spaces, kinds, limit }: SearchOptions,
): SearchResult => {
	const started = performance.now();
	const terms = queryTerms(query);
	if (terms.length === 0 || spaces.length === 0) {
		return { facts: [], passages: [], tookMs: 0 };
	}
	const neighbour = db.prepare(
		"SELECT text FROM chunks WHERE document = ? AND ord = ?",
	);
	const run = (join: "and" | "or") => {
		const match = matchExpression(terms, join);
		if (match === null) return { facts: [], passages: [] };
		const facts: FactHit[] = db
			.prepare(
				`SELECT ${FACT_COLUMNS},
				highlight(facts_fts, 0, '${MARK_OPEN}', '${MARK_CLOSE}') AS title_marked,
				highlight(facts_fts, 1, '${MARK_OPEN}', '${MARK_CLOSE}') AS body_marked
				FROM facts_fts JOIN facts f ON f.id = facts_fts.rowid
				WHERE facts_fts MATCH ? AND f.status = 'active'
				AND f.space IN (${placeholders(spaces)})
				ORDER BY bm25(facts_fts, 3, 1, 2) LIMIT ${FACT_LIMIT}`,
			)
			.all(match, ...spaces)
			.map((raw) => {
				const row = factHitRow.parse(raw);
				return {
					fact: toFact(raw),
					title: parseMarks(row.title_marked),
					body: parseMarks(row.body_marked),
				};
			});
		const kindFilter =
			kinds === undefined || kinds.length === 0
				? ""
				: `AND d.kind IN (${placeholders(kinds)})`;
		const passages: Passage[] = db
			.prepare(
				`SELECT c.id AS chunk, c.ord, d.id AS document, d.title, d.kind, d.space,
				d.date, d.source_uri, c.heading_path, c.page_from, c.page_to,
				highlight(chunks_fts, 2, '${MARK_OPEN}', '${MARK_CLOSE}') AS marked,
				bm25(chunks_fts, 3, 2, 1) AS score
				FROM chunks_fts
				JOIN chunks c ON c.id = chunks_fts.rowid
				JOIN documents d ON d.id = c.document
				WHERE chunks_fts MATCH ? AND d.space IN (${placeholders(spaces)})
				${kindFilter}
				ORDER BY score LIMIT ?`,
			)
			.all(match, ...spaces, ...(kinds ?? []), limit)
			.map((raw) => {
				const row = passageRow.parse(raw);
				const before = textRow.safeParse(
					neighbour.get(row.document, row.ord - 1),
				);
				const after = textRow.safeParse(
					neighbour.get(row.document, row.ord + 1),
				);
				return {
					chunk: row.chunk,
					document: {
						id: row.document,
						title: row.title,
						kind: row.kind,
						space: row.space,
						date: row.date,
						sourceUri: row.source_uri,
					},
					headingPath: z.array(z.string()).parse(JSON.parse(row.heading_path)),
					pageFrom: row.page_from,
					pageTo: row.page_to,
					snippet: cropMarked(parseMarks(row.marked), SNIPPET_LENGTH),
					before: before.success
						? cut(before.data.text, NEIGHBOUR_LENGTH, true)
						: null,
					after: after.success
						? cut(after.data.text, NEIGHBOUR_LENGTH, false)
						: null,
					// BM25 in SQLite is lower for better matches.
					score: -row.score,
				};
			});
		return { facts, passages };
	};
	const all = run("and");
	const found =
		all.facts.length + all.passages.length > 0 || terms.length === 1
			? all
			: run("or");
	return { ...found, tookMs: performance.now() - started };
};
