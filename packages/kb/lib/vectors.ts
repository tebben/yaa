import type { DatabaseSync } from "node:sqlite";
import type { DocumentKind } from "@yaa/contracts/kb";
import { inTransaction } from "@yaa/core/storage";
import * as z from "zod";

// A vector at 8 bits. Cosine distance ignores a vector's length, so each is
// scaled by its own largest value first: that keeps the most precision.
export const toInt8 = (values: readonly number[]): Int8Array => {
	const largest = values.reduce(
		(max, value) => Math.max(max, Math.abs(value)),
		0,
	);
	const scale = largest === 0 ? 0 : 127 / largest;
	return Int8Array.from(values, (value) => Math.round(value * scale));
};

// What a passage is embedded as: where it sits, then its text.
export const passageText = (context: string, text: string) =>
	`${context}\n\n${text}`;

const chunkRow = z.object({
	id: z.number(),
	context: z.string(),
	text: z.string(),
	space: z.string(),
	kind: z.string(),
});

const nearRow = z.object({ chunk: z.number(), distance: z.number() });

const documentRow = z.object({ document: z.number() });

const placeholders = (values: readonly unknown[]) =>
	values.map(() => "?").join(", ");

export type ChunkToEmbed = z.infer<typeof chunkRow>;

export type Vectors = {
	// The document's chunks that have no vector yet, in order.
	missing(document: number): ChunkToEmbed[];
	// Documents with a chunk that has no vector yet.
	documentsMissing(): number[];
	put(rows: readonly { chunk: ChunkToEmbed; vector: Int8Array }[]): void;
	// The closest chunks in these spaces and kinds, closest first.
	nearest(
		vector: Int8Array,
		spaces: readonly string[],
		kinds: readonly DocumentKind[] | undefined,
		k: number,
	): { chunk: number; distance: number }[];
	drop(): void;
};

// One sqlite-vec table per embedding model, so vectors from different models
// never mix (docs/spec/16-knowledge-base.md, Storage). Space and kind are
// metadata columns, so a search filters before it ranks. Triggers keep it in
// step with the chunks: a moved document's vectors go, to be made again,
// since sqlite-vec 0.1.9 cannot change a metadata column from a trigger.
export const openVectors = (
	db: DatabaseSync,
	model: string,
	dimensions: number,
): Vectors => {
	const table = `vectors_${model.replace(/[^a-z0-9]/gi, "_")}`;
	db.exec(`CREATE VIRTUAL TABLE IF NOT EXISTS ${table} USING vec0 (
		chunk INTEGER PRIMARY KEY,
		space TEXT,
		kind TEXT,
		embedding int8[${dimensions}] distance_metric=cosine
	);
	CREATE TRIGGER IF NOT EXISTS ${table}_chunk_gone AFTER DELETE ON chunks BEGIN
		DELETE FROM ${table} WHERE chunk = old.id;
	END;
	CREATE TRIGGER IF NOT EXISTS ${table}_moved AFTER UPDATE OF space ON documents
	WHEN new.space != old.space BEGIN
		DELETE FROM ${table}
		WHERE chunk IN (SELECT id FROM chunks WHERE document = new.id);
	END;`);
	const missingWhere = `NOT EXISTS (SELECT 1 FROM ${table} v WHERE v.chunk = c.id)`;
	return {
		missing: (document) =>
			db
				.prepare(
					`SELECT c.id, c.context, c.text, d.space, d.kind FROM chunks c
					JOIN documents d ON d.id = c.document
					WHERE c.document = ? AND ${missingWhere} ORDER BY c.ord`,
				)
				.all(document)
				.map((raw) => chunkRow.parse(raw)),
		documentsMissing: () =>
			db
				.prepare(
					`SELECT DISTINCT c.document FROM chunks c WHERE ${missingWhere}`,
				)
				.all()
				.map((raw) => documentRow.parse(raw).document),
		put(rows) {
			const insert = db.prepare(
				`INSERT INTO ${table} (chunk, space, kind, embedding) VALUES (?, ?, ?, vec_int8(?))`,
			);
			inTransaction(db, () => {
				for (const { chunk, vector } of rows) {
					// sqlite-vec takes only integers as keys, and a JS number
					// binds as a real.
					insert.run(BigInt(chunk.id), chunk.space, chunk.kind, vector);
				}
			});
		},
		nearest(vector, spaces, kinds, k) {
			if (spaces.length === 0) return [];
			const kindFilter =
				kinds === undefined || kinds.length === 0
					? ""
					: `AND kind IN (${placeholders(kinds)})`;
			return db
				.prepare(
					`SELECT chunk, distance FROM ${table}
					WHERE embedding MATCH vec_int8(?) AND k = ?
					AND space IN (${placeholders(spaces)}) ${kindFilter}
					ORDER BY distance`,
				)
				.all(vector, k, ...spaces, ...(kinds ?? []))
				.map((raw) => nearRow.parse(raw));
		},
		drop() {
			db.exec(`DROP TRIGGER IF EXISTS ${table}_chunk_gone;
			DROP TRIGGER IF EXISTS ${table}_moved;
			DROP TABLE IF EXISTS ${table};`);
		},
	};
};
