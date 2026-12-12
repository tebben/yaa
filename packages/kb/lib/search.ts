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
import { fuseRanks } from "./fuse.ts";
import type { Embedder } from "./models/models.ts";
import {
	cropMarked,
	MARK_CLOSE,
	MARK_OPEN,
	matchExpression,
	parseMarks,
	queryTerms,
} from "./query.ts";
import type { Vectors } from "./vectors.ts";

const SNIPPET_LENGTH = 320;
const NEIGHBOUR_LENGTH = 240;
const FACT_LIMIT = 5;
// How many hits each ranking gives the fusion.
const CANDIDATES = 50;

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
	text: z.string(),
});

const keywordRow = z.object({ chunk: z.number(), marked: z.string() });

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

// Ranking by meaning: the embedding model and the vectors it made.
export type Semantic = { embedder: Embedder; vectors: Vectors };

export type SearchOptions = {
	query: string;
	spaces: readonly string[];
	kinds: readonly DocumentKind[] | undefined;
	limit: number;
};

// Facts by keyword, and passages that match by BM25 over the chunks' title,
// heading path and text, or are near the query by meaning, fused by
// reciprocal rank. Space and kind filter in SQL before ranking
// (docs/spec/16-knowledge-base.md, Search). All words must match; when none
// does, any may. Without `semantic`, or when it fails, keywords rank alone.
export const search = async ({
	db,
	options: { query, spaces, kinds, limit },
	semantic,
	onError,
}: {
	db: DatabaseSync;
	options: SearchOptions;
	semantic: Semantic | undefined;
	onError(message: string, error: unknown): void;
}): Promise<SearchResult> => {
	const started = performance.now();
	const terms = queryTerms(query);
	if (terms.length === 0 || spaces.length === 0) {
		return { facts: [], passages: [], semantic: false, tookMs: 0 };
	}
	const kindFilter =
		kinds === undefined || kinds.length === 0
			? ""
			: `AND d.kind IN (${placeholders(kinds)})`;
	const run = (join: "and" | "or") => {
		const match = matchExpression(terms, join);
		if (match === null) return { facts: [], keywords: [] };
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
		const keywords = db
			.prepare(
				`SELECT c.id AS chunk,
				highlight(chunks_fts, 2, '${MARK_OPEN}', '${MARK_CLOSE}') AS marked
				FROM chunks_fts
				JOIN chunks c ON c.id = chunks_fts.rowid
				JOIN documents d ON d.id = c.document
				WHERE chunks_fts MATCH ? AND d.space IN (${placeholders(spaces)})
				${kindFilter}
				ORDER BY bm25(chunks_fts, 3, 2, 1) LIMIT ${CANDIDATES}`,
			)
			.all(match, ...spaces, ...(kinds ?? []))
			.map((raw) => keywordRow.parse(raw));
		return { facts, keywords };
	};
	const all = run("and");
	const { facts, keywords } =
		all.facts.length + all.keywords.length > 0 || terms.length === 1
			? all
			: run("or");

	let near: number[] = [];
	let byMeaning = false;
	if (semantic !== undefined) {
		try {
			const [vector] = await semantic.embedder.embed([query], "query");
			if (vector !== undefined) {
				near = semantic.vectors
					.nearest(vector, spaces, kinds, CANDIDATES)
					.map((hit) => hit.chunk);
				byMeaning = true;
			}
		} catch (error) {
			onError("searching by meaning failed; keywords only", error);
		}
	}

	const marked = new Map(
		keywords.map((hit) => [hit.chunk, parseMarks(hit.marked)]),
	);
	const fused = fuseRanks([keywords.map((hit) => hit.chunk), near]).slice(
		0,
		limit,
	);
	const row = db.prepare(
		`SELECT c.id AS chunk, c.ord, d.id AS document, d.title, d.kind, d.space,
		d.date, d.source_uri, c.heading_path, c.page_from, c.page_to, c.text
		FROM chunks c JOIN documents d ON d.id = c.document WHERE c.id = ?`,
	);
	const neighbour = db.prepare(
		"SELECT text FROM chunks WHERE document = ? AND ord = ?",
	);
	const passages: Passage[] = fused.map(({ id, score }) => {
		const found = passageRow.parse(row.get(id));
		const before = textRow.safeParse(
			neighbour.get(found.document, found.ord - 1),
		);
		const after = textRow.safeParse(
			neighbour.get(found.document, found.ord + 1),
		);
		return {
			chunk: found.chunk,
			document: {
				id: found.document,
				title: found.title,
				kind: found.kind,
				space: found.space,
				date: found.date,
				sourceUri: found.source_uri,
			},
			headingPath: z.array(z.string()).parse(JSON.parse(found.heading_path)),
			pageFrom: found.page_from,
			pageTo: found.page_to,
			// A passage found by meaning alone has no words to mark.
			snippet: cropMarked(
				marked.get(id) ?? { text: found.text, marks: [] },
				SNIPPET_LENGTH,
			),
			before: before.success
				? cut(before.data.text, NEIGHBOUR_LENGTH, true)
				: null,
			after: after.success
				? cut(after.data.text, NEIGHBOUR_LENGTH, false)
				: null,
			score,
		};
	});
	return {
		facts,
		passages,
		semantic: byMeaning,
		tookMs: performance.now() - started,
	};
};
