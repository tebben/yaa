import type { DatabaseSync } from "node:sqlite";
import type {
	DocumentFilter,
	FactHit,
	Passage,
	SearchResult,
} from "@yaa/contracts/kb";
import { documentKind } from "@yaa/contracts/kb";
import * as z from "zod";
import { FACT_COLUMNS, toFact } from "./facts.ts";
import { filterSql } from "./filter.ts";
import { fuseRanks } from "./fuse.ts";
import type { Embedder, Reranker } from "./models/models.ts";
import {
	cropMarked,
	MARK_CLOSE,
	MARK_OPEN,
	matchExpression,
	parseMarks,
	queryTerms,
} from "./query.ts";
import { passageText, type Vectors } from "./vectors.ts";

const SNIPPET_LENGTH = 320;
const NEIGHBOUR_LENGTH = 240;
const FACT_LIMIT = 5;
// How many hits each ranking gives the fusion.
const CANDIDATES = 50;
// How many more neighbours are asked for when a filter that the vectors
// cannot apply themselves will drop some.
const OVERSAMPLE = 4;
// How many of the fused passages the reranker puts in order.
const RERANK_TOP = 40;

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

const chunkRow = z.object({ chunk: z.number() });

const contextRow = z.object({ context: z.string(), text: z.string() });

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
	filter: DocumentFilter;
	limit: number;
};

// Facts by keyword, and passages that match by BM25 over the chunks' title,
// heading path and text, or are near the query by meaning, fused by
// reciprocal rank. The spaces and the filter apply in SQL before the
// ranks are fused (docs/spec/16-knowledge-base.md, Search); the vectors
// filter by space and kind themselves, and the rest after, from more
// neighbours. Facts are narrowed by tags only, the one filter they have.
// A reranker, when there is one, then puts the top fused passages in order
// of how well each answers the query; when it fails, the fused order
// stands. All words must match; when none
// does, any may. Without `semantic`, or when it fails, keywords rank alone.
export const search = async ({
	db,
	options: { query, spaces, filter, limit },
	semantic,
	reranker,
	onError,
}: {
	db: DatabaseSync;
	options: SearchOptions;
	semantic: Semantic | undefined;
	reranker: Reranker | undefined;
	onError(message: string, error: unknown): void;
}): Promise<SearchResult> => {
	const started = performance.now();
	const terms = queryTerms(query);
	if (terms.length === 0 || spaces.length === 0) {
		return {
			facts: [],
			passages: [],
			semantic: false,
			reranked: false,
			tookMs: 0,
		};
	}
	const narrowed = filterSql(filter);
	const factTags = filter.tags ?? [];
	const factFilter =
		factTags.length === 0
			? ""
			: `AND EXISTS (SELECT 1 FROM json_each(f.tags) WHERE value IN (${placeholders(factTags)}))`;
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
				AND f.space IN (${placeholders(spaces)}) ${factFilter}
				ORDER BY bm25(facts_fts, 3, 1, 2) LIMIT ${FACT_LIMIT}`,
			)
			.all(match, ...spaces, ...factTags)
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
				${narrowed.sql}
				ORDER BY bm25(chunks_fts, 3, 2, 1) LIMIT ${CANDIDATES}`,
			)
			.all(match, ...spaces, ...narrowed.params)
			.map((raw) => keywordRow.parse(raw));
		return { facts, keywords };
	};
	const all = run("and");
	const { facts, keywords } =
		all.facts.length + all.keywords.length > 0 || terms.length === 1
			? all
			: run("or");

	// The chunks of these that the filter keeps, in their order.
	const keep = (chunks: number[]): number[] => {
		if (narrowed.sql === "" || chunks.length === 0) return chunks;
		const kept = new Set(
			db
				.prepare(
					`SELECT c.id AS chunk FROM chunks c JOIN documents d ON d.id = c.document
					WHERE c.id IN (${placeholders(chunks)}) ${narrowed.sql}`,
				)
				.all(...chunks, ...narrowed.params)
				.map((raw) => chunkRow.parse(raw).chunk),
		);
		return chunks.filter((chunk) => kept.has(chunk));
	};
	let near: number[] = [];
	let byMeaning = false;
	if (semantic !== undefined) {
		try {
			const [vector] = await semantic.embedder.embed([query], "query");
			if (vector !== undefined) {
				const found = semantic.vectors
					.nearest(
						vector,
						spaces,
						filter.kinds,
						narrowed.sql === "" ? CANDIDATES : CANDIDATES * OVERSAMPLE,
					)
					.map((hit) => hit.chunk);
				near = keep(found).slice(0, CANDIDATES);
				byMeaning = true;
			}
		} catch (error) {
			onError("searching by meaning failed; keywords only", error);
		}
	}

	const marked = new Map(
		keywords.map((hit) => [hit.chunk, parseMarks(hit.marked)]),
	);
	const byKeyword = keywords.map((hit) => hit.chunk);
	const rankIn = (list: readonly number[], id: number) => {
		const index = list.indexOf(id);
		return index === -1 ? null : index + 1;
	};
	let ranked = fuseRanks([byKeyword, near]);
	const relevance = new Map<number, number>();
	if (reranker !== undefined && ranked.length > 1) {
		const top = ranked.slice(0, RERANK_TOP);
		const passage = db.prepare("SELECT context, text FROM chunks WHERE id = ?");
		try {
			const scores = await reranker.rerank(
				query,
				top.map(({ id }) => {
					const { context, text } = contextRow.parse(passage.get(id));
					return passageText(context, text);
				}),
			);
			top.forEach(({ id }, index) => {
				relevance.set(id, scores[index] ?? 0);
			});
			ranked = [
				...top.toSorted(
					(a, b) => (relevance.get(b.id) ?? 0) - (relevance.get(a.id) ?? 0),
				),
				...ranked.slice(RERANK_TOP),
			];
		} catch (error) {
			onError("reranking failed; fused order", error);
		}
	}
	const fused = ranked.slice(0, limit);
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
			relevance: relevance.get(id) ?? null,
			ranks: { keyword: rankIn(byKeyword, id), vector: rankIn(near, id) },
		};
	});
	return {
		facts,
		passages,
		semantic: byMeaning,
		reranked: relevance.size > 0,
		tookMs: performance.now() - started,
	};
};
