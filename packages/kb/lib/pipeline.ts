import { basename } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import {
	type Activity,
	batch as batchSchema,
	type DocumentKind,
	documentKind,
	type Job,
	jobState,
	type SpaceSettings,
} from "@yaa/contracts/kb";
import { inTransaction } from "@yaa/core/storage";
import * as z from "zod";
import type { Blobs } from "./blobs.ts";
import { chunkBlocks, contextHeader } from "./chunk.ts";
import type { DocumentStore } from "./documents.ts";
import { enrich, withDescription } from "./enrich.ts";
import type { Extracted } from "./extract/extracted.ts";
import { extractHtml } from "./extract/html.ts";
import { extractMarkdown } from "./extract/markdown.ts";
import { pageImage } from "./extract/page-image.ts";
import { extractPdf } from "./extract/pdf.ts";
import { extractText } from "./extract/text.ts";
import type { Describer, PageReader } from "./models/models.ts";
import type { Semantic } from "./search.ts";
import { passageText } from "./vectors.ts";

// Chunks embedded in one request.
const EMBED_BATCH = 16;

// The stages a document goes through, in order (docs/spec/16-knowledge-base.md,
// Ingest). Enrich comes before chunk, as each chunk's context header holds
// the summary.
export const STAGES = ["extract", "ocr", "enrich", "chunk", "embed"] as const;
export type Stage = (typeof STAGES)[number];

// Bumped when a stage's output changes, so derived rows say which made them.
export const PIPELINE_VERSION = 3;

// Queued jobs shown of each batch, after its running and failed ones.
const NEXT_SHOWN = 5;
// How long a finished batch stays in Activity, and in the database.
const DONE_SHOWN_MS = 60 * 60_000;
const DONE_KEPT_MS = 24 * 60 * 60_000;
// The recent runs of a stage its time left is guessed from.
const RECENT_RUNS = 50;

const jobRow = z.object({
	document: z.number(),
	title: z.string(),
	kind: documentKind,
	stage: z.string(),
	state: jobState,
	error: z.string().nullable(),
	at: z.number(),
	done: z.number().nullable(),
	total: z.number().nullable(),
	batch: z.number().nullable(),
});

const settledList = batchSchema.shape.settled;
export type SettledFile = z.infer<typeof settledList>[number];

const batchRow = z.object({
	id: z.number(),
	label: z.string(),
	space: z.string().nullable(),
	source: z.number().nullable(),
	at: z.number(),
	total: z.number(),
	left: z.number(),
	failed: z.number(),
	settled: z.string().transform((raw) => settledList.parse(JSON.parse(raw))),
});

const toJob = ({ done, total, ...row }: z.infer<typeof jobRow>): Job => ({
	...row,
	progress: done === null || total === null ? null : { done, total },
});

const nextRow = z.object({
	document: z.number(),
	stage: z.enum(STAGES),
	hash: z.string(),
	file_name: z.string().nullable(),
});

const decoder = new TextDecoder();

// What a stage did, in a few words, and the model it ran, if any.
type Step = { note: string; model: string | null };

// Reads a file of a format plugins read, by the extension of its name.
export type ExtractFile = (
	name: string,
	bytes: Uint8Array,
) => Promise<Extracted>;

const extract = async (
	kind: DocumentKind,
	bytes: Uint8Array,
	fileName: string | null,
	extractFile: ExtractFile,
): Promise<Extracted & { note: string }> => {
	switch (kind) {
		case "file": {
			if (fileName === null) throw new Error("The document has no file name");
			const found = await extractFile(fileName, bytes);
			return { ...found, note: `${found.blocks.length} blocks` };
		}
		case "issue":
		case "request":
		case "message":
		case "markdown": {
			const found = extractMarkdown(decoder.decode(bytes));
			return { ...found, note: `${found.blocks.length} blocks` };
		}
		case "text": {
			const found = extractText(decoder.decode(bytes));
			return { ...found, note: `${found.blocks.length} paragraphs` };
		}
		case "html": {
			const found = extractHtml(decoder.decode(bytes));
			return { ...found, note: `${found.blocks.length} blocks` };
		}
		case "pdf": {
			const found = await extractPdf(bytes);
			const scanned =
				found.scanned.length > 0
					? ` · ${found.scanned.length} without text`
					: "";
			return {
				...found,
				note: `PDF text layer · ${found.pages ?? 0} pages${scanned}`,
			};
		}
		case "image":
			return {
				blocks: [],
				title: null,
				pages: 1,
				author: null,
				date: null,
				scanned: [1],
				tags: [],
				properties: [],
				note: "Image",
			};
	}
};

// A space's settings, the tags dismissed there, and the engines they name:
// a model that is downloaded, a plugin's OCR engine, or the agent where the
// space allows agents; and, when nothing reads its scans, why they wait.
export type Engines = {
	settings: SpaceSettings;
	dismissed: string[];
	reader: PageReader | undefined;
	describer: Describer | undefined;
	waitingFor: string;
};

// What queued documents together, which Activity shows them under: a
// source's sync, files added by hand to a space, a model put to work.
// Documents queued with the same label, space and source join its batch
// while that has documents left.
export type BatchOf = {
	label: string;
	space: string | null;
	source: number | null;
};

export type Pipeline = {
	// Queues the document from the first stage.
	queue(document: number, batch: BatchOf): void;
	// Queues these documents from a later stage, unless they wait already.
	queueFrom(stage: Stage, documents: readonly number[], batch: BatchOf): void;
	// Runs queued jobs one at a time until none is left, unless paused; one
	// run at a time.
	run(): Promise<void>;
	// Stops before the next job, or goes on; not kept over a restart.
	pause(paused: boolean): void;
	// Marks batches with no documents left done, unless held; after
	// documents went.
	settle(): void;
	// Keeps the batch like this one open until the returned function is
	// called, so the files of one sync share a batch however the queue keeps
	// up.
	hold(batch: BatchOf): () => void;
	// What a source's sync did with a file after ingest, shown on its batch.
	noteSettled(file: SettledFile, batch: BatchOf): void;
	activity(): Activity;
	// Documents chunked by an older version of the pipeline.
	outdated(): number[];
};

// The ingest queue, kept in `jobs` so a quit resumes where it was. A
// document has at most one job: its next stage. A job that fails stays, with
// its error, until it is run again.
export const createPipeline = ({
	db,
	blobs,
	documents,
	semantic,
	engines,
	extractFile,
	now,
	onChange,
	onDone,
}: {
	db: DatabaseSync;
	blobs: Blobs;
	documents: DocumentStore;
	// The embedding model, while it is on.
	semantic(): Semantic | undefined;
	// What processes a space's documents, by its settings.
	engines(space: string): Engines;
	extractFile: ExtractFile;
	now: () => number;
	onChange(): void;
	// A document went through every stage and is ready.
	onDone(document: number): void;
}): Pipeline => {
	let running: Promise<void> | undefined;
	let paused = false;
	// A run was asked for while one ran: it looks again before it ends.
	let again = false;

	const record = (
		document: number,
		stage: Stage,
		{ note, model }: Step,
		ms: number,
	) =>
		db
			.prepare(
				"INSERT INTO history (document, stage, at, note, model, ms) VALUES (?, ?, ?, ?, ?, ?)",
			)
			.run(document, stage, now(), note, model, ms);

	const advance = (document: number, stage: Stage) => {
		const next = STAGES[STAGES.indexOf(stage) + 1];
		if (next === undefined) {
			db.prepare("DELETE FROM jobs WHERE document = ?").run(document);
			onDone(document);
		} else {
			db.prepare(
				"UPDATE jobs SET stage = ?, state = 'queued', error = NULL, at = ?, done = NULL, total = NULL WHERE document = ?",
			).run(next, now(), document);
		}
	};

	// How far the document's stage got, in pages or passages.
	const progress = (document: number, done: number, total: number) => {
		db.prepare("UPDATE jobs SET done = ?, total = ? WHERE document = ?").run(
			done,
			total,
			document,
		);
		onChange();
	};

	// How many holds each batch key has.
	const held = new Map<string, number>();
	const keyOf = ({ label, space, source }: BatchOf) =>
		JSON.stringify([label, space, source]);
	const settle = () => {
		const idle = db
			.prepare(
				`SELECT id, label, space, source FROM batches WHERE done_at IS NULL
				AND NOT EXISTS (SELECT 1 FROM jobs WHERE batch = batches.id)`,
			)
			.all()
			.map((row) =>
				z
					.object({
						id: z.number(),
						label: z.string(),
						space: z.string().nullable(),
						source: z.number().nullable(),
					})
					.parse(row),
			)
			.filter((batch) => !held.has(keyOf(batch)));
		const done = db.prepare("UPDATE batches SET done_at = ? WHERE id = ?");
		for (const { id } of idle) done.run(now(), id);
		db.prepare("DELETE FROM batches WHERE done_at < ?").run(
			now() - DONE_KEPT_MS,
		);
	};

	// The batch documents join: the open one like it, or a new one.
	const openBatch = ({ label, space, source }: BatchOf): number => {
		const open = db
			.prepare(
				`SELECT id FROM batches WHERE done_at IS NULL AND label = ?
				AND space IS ? AND source IS ? ORDER BY id DESC LIMIT 1`,
			)
			.get(label, space, source);
		const row =
			open ??
			db
				.prepare(
					"INSERT INTO batches (label, space, source, at) VALUES (?, ?, ?, ?) RETURNING id",
				)
				.get(label, space, source, now());
		return z.object({ id: z.number() }).parse(row).id;
	};
	const grow = (batch: number, by: number) => {
		if (by > 0) {
			db.prepare("UPDATE batches SET total = total + ? WHERE id = ?").run(
				by,
				batch,
			);
		}
	};

	// Embeds the chunks that have no vector yet, a batch at a time, so a quit
	// halfway keeps what was done.
	const embed = async (document: number): Promise<Step> => {
		let embedded = 0;
		let name: string | undefined;
		const total = semantic()?.vectors.missing(document).length ?? 0;
		for (;;) {
			const on = semantic();
			if (on === undefined) break;
			name = on.embedder.name;
			const batch = on.vectors.missing(document).slice(0, EMBED_BATCH);
			if (batch.length === 0) break;
			const vectors = await on.embedder.embed(
				batch.map((chunk) => passageText(chunk.context, chunk.text)),
				"passage",
			);
			on.vectors.put(
				batch.map((chunk, index) => {
					const vector = vectors[index];
					if (vector === undefined) {
						throw new Error("The model returned fewer vectors than asked");
					}
					return { chunk, vector };
				}),
			);
			embedded += batch.length;
			progress(document, embedded, total);
		}
		if (name === undefined) return { note: "Keywords only", model: null };
		return { note: "Keywords and meaning", model: name };
	};

	// Reads the pages with no text, one at a time, so a quit halfway keeps
	// what was read. Without a model, or with OCR off for the space, they
	// wait.
	const ocr = async (
		document: number,
		space: string,
		kind: DocumentKind,
		hash: string,
	): Promise<Step> => {
		const pages = documents.ocrPages(document);
		if (pages.length === 0) return { note: "Not needed", model: null };
		const { reader: engine, waitingFor } = engines(space);
		const waiting = `${pages.length} ${pages.length === 1 ? "page waits" : "pages wait"} ${waitingFor}`;
		if (engine === undefined) return { note: waiting, model: null };
		const bytes = blobs.read(hash);
		progress(document, 0, pages.length);
		for (const [index, page] of pages.entries()) {
			const blocks = await engine.read(await pageImage(kind, bytes, page));
			documents.addPage(document, page, blocks);
			progress(document, index + 1, pages.length);
		}
		return {
			note: `${pages.length} ${pages.length === 1 ? "page" : "pages"}`,
			model: engine.name,
		};
	};

	// Rules first; the space's summary model, if it has one, writes the
	// title, summary and language over them, picks tags from those the
	// space's documents already have and, where the space asks, suggests new
	// ones. If it fails,
	// the rules' stand, the history says why, and the model tries again when
	// the KB next opens.
	const enrichDocument = async (id: number): Promise<Step> => {
		const document = documents.require(id);
		const fileName =
			document.fileName ??
			(document.sourceUri === null
				? document.title
				: basename(document.sourceUri));
		const blocks = documents.blocks(id);
		const {
			settings: { suggestTags },
			dismissed,
			describer: model,
		} = engines(document.space);
		const tagging = {
			existing: documents.tagsIn(document.space),
			suggest: suggestTags,
		};
		const rules = enrich({ fileName, blocks });
		let found = rules;
		let by = "by rules";
		let described: string | null = null;
		// The model that wrote them; null when the rules did.
		let writer: string | null = null;
		if (model !== undefined && blocks.length > 0) {
			try {
				found = withDescription(rules, await model.describe(blocks, tagging), {
					...tagging,
					dismissed,
				});
				by = `by ${model.name}`;
				described = model.model;
				writer = model.name;
			} catch (error) {
				const message = error instanceof Error ? error.message : String(error);
				by = `by rules, as ${model.name} failed: ${message}`;
			}
		} else if (model !== undefined) {
			described = model.model;
		}
		documents.setEnriched(id, found, described);
		const what = [
			found.summary !== null && "a summary",
			found.language !== null && `language ${found.language}`,
			found.date !== null && "a date",
			found.tags.length > 0 && `tags ${found.tags.join(", ")}`,
			found.suggested.length > 0 &&
				`suggested tags ${found.suggested.join(", ")}`,
		].filter((part) => part !== false);
		return {
			note: what.length === 0 ? "nothing found" : `${what.join(", ")}, ${by}`,
			model: writer,
		};
	};

	const runStage = async (job: z.infer<typeof nextRow>): Promise<Step> => {
		const { kind, space } = documents.require(job.document);
		switch (job.stage) {
			case "extract": {
				const found = await extract(
					kind,
					blobs.read(job.hash),
					job.file_name,
					extractFile,
				);
				documents.setExtracted(job.document, found, found.blocks);
				return { note: found.note, model: null };
			}
			case "enrich":
				return enrichDocument(job.document);
			case "chunk": {
				const document = documents.require(job.document);
				const chunks = chunkBlocks(documents.blocks(job.document));
				inTransaction(db, () => {
					db.prepare("DELETE FROM chunks WHERE document = ?").run(job.document);
					const insert = db.prepare(
						`INSERT INTO chunks (document, ord, heading_path, text, context, page_from, page_to, pipeline)
						VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
					);
					chunks.forEach((chunk, ord) => {
						insert.run(
							job.document,
							ord,
							JSON.stringify(chunk.headingPath),
							chunk.text,
							contextHeader(
								document.title,
								chunk.headingPath,
								document.summary,
								document.properties,
							),
							chunk.pageFrom,
							chunk.pageTo,
							PIPELINE_VERSION,
						);
					});
				});
				return {
					note: `${chunks.length} ${chunks.length === 1 ? "passage" : "passages"}`,
					model: null,
				};
			}
			case "ocr":
				return ocr(job.document, space, kind, job.hash);
			case "embed":
				return embed(job.document);
		}
		throw new Error(`Unknown stage ${job.stage}`);
	};

	const step = async (): Promise<boolean> => {
		if (paused) return false;
		const raw = db
			.prepare(
				`SELECT j.document, j.stage, d.hash, d.file_name FROM jobs j
				JOIN documents d ON d.id = j.document
				WHERE j.state != 'failed' ORDER BY j.at, j.document LIMIT 1`,
			)
			.get();
		if (raw === undefined) return false;
		const job = nextRow.parse(raw);
		db.prepare(
			"UPDATE jobs SET state = 'running', at = ? WHERE document = ?",
		).run(now(), job.document);
		onChange();
		const started = performance.now();
		try {
			const step = await runStage(job);
			record(job.document, job.stage, step, performance.now() - started);
			advance(job.document, job.stage);
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			db.prepare(
				"UPDATE jobs SET state = 'failed', error = ?, at = ? WHERE document = ?",
			).run(message, now(), job.document);
			record(
				job.document,
				job.stage,
				{ note: `failed: ${message}`, model: null },
				0,
			);
		}
		settle();
		onChange();
		return true;
	};

	return {
		queue(document, of) {
			inTransaction(db, () => {
				const batch = openBatch(of);
				const joined = db
					.prepare("SELECT 1 FROM jobs WHERE document = ? AND batch = ?")
					.get(document, batch);
				db.prepare(
					`INSERT INTO jobs (document, stage, state, error, at, batch) VALUES (?, ?, 'queued', NULL, ?, ?)
					ON CONFLICT (document) DO UPDATE SET stage = excluded.stage, state = 'queued', error = NULL,
					at = excluded.at, batch = excluded.batch, done = NULL, total = NULL`,
				).run(document, STAGES[0], now(), batch);
				if (joined === undefined) grow(batch, 1);
			});
		},
		queueFrom(stage, list, of) {
			if (list.length === 0) return;
			inTransaction(db, () => {
				const insert = db.prepare(
					`INSERT INTO jobs (document, stage, state, error, at, batch) VALUES (?, ?, 'queued', NULL, ?, ?)
					ON CONFLICT (document) DO NOTHING`,
				);
				const batch = openBatch(of);
				let added = 0;
				for (const document of list) {
					added += Number(insert.run(document, stage, now(), batch).changes);
				}
				grow(batch, added);
			});
			settle();
		},
		run() {
			if (running !== undefined) again = true;
			if (paused) return Promise.resolve();
			running ??= (async () => {
				// A job that was running when the KB stopped runs again.
				db.prepare(
					"UPDATE jobs SET state = 'queued' WHERE state = 'running'",
				).run();
				do {
					again = false;
					while (await step()) {
						// Lets requests in between jobs.
						await new Promise((resolve) => setImmediate(resolve));
					}
				} while (again);
			})().finally(() => {
				running = undefined;
			});
			return running;
		},
		pause(pause) {
			paused = pause;
			onChange();
		},
		settle,
		hold(of) {
			const key = keyOf(of);
			held.set(key, (held.get(key) ?? 0) + 1);
			return () => {
				const left = (held.get(key) ?? 1) - 1;
				if (left === 0) held.delete(key);
				else held.set(key, left);
				settle();
				onChange();
			};
		},
		noteSettled(file, of) {
			const batch = openBatch(of);
			db.prepare(
				"UPDATE batches SET settled = json_insert(settled, '$[#]', json(?)) WHERE id = ?",
			).run(JSON.stringify(file), batch);
			settle();
			onChange();
		},
		outdated() {
			return db
				.prepare(
					"SELECT DISTINCT document AS id FROM chunks WHERE pipeline < ?",
				)
				.all(PIPELINE_VERSION)
				.map((raw) => z.object({ id: z.number() }).parse(raw).id);
		},
		activity() {
			const jobs = db
				.prepare(
					`SELECT document, title, kind, stage, state, error, at, done, total, batch FROM (
						SELECT j.document, d.title, d.kind, j.stage, j.state, j.error, j.at, j.done, j.total, j.batch,
						row_number() OVER (PARTITION BY j.batch, j.state = 'queued' ORDER BY j.at, j.document) AS place
						FROM jobs j JOIN documents d ON d.id = j.document
					) WHERE state != 'queued' OR place <= ?
					ORDER BY state = 'queued', at, document`,
				)
				.all(NEXT_SHOWN)
				.map((raw) => toJob(jobRow.parse(raw)));
			const waiting = db
				.prepare(
					"SELECT stage, count(*) AS count FROM jobs WHERE state != 'failed' GROUP BY stage",
				)
				.all()
				.map((raw) =>
					z.object({ stage: z.string(), count: z.number() }).parse(raw),
				);
			const stages: Record<string, number> = {};
			for (const stage of STAGES) stages[stage] = 0;
			for (const { stage, count } of waiting) stages[stage] = count;
			const batches = db
				.prepare(
					`SELECT b.id, b.label, b.space, b.source, b.at, b.total,
					(SELECT count(*) FROM jobs j WHERE j.batch = b.id) AS left,
					(SELECT count(*) FROM jobs j WHERE j.batch = b.id AND j.state = 'failed') AS failed,
					b.settled
					FROM batches b WHERE b.done_at IS NULL OR b.done_at >= ?
					ORDER BY b.done_at IS NOT NULL, b.at DESC, b.id DESC`,
				)
				.all(now() - DONE_SHOWN_MS)
				.map((raw) => batchRow.parse(raw));
			// Each stage's mean time over its recent runs, for each document
			// waiting for it or a stage before it.
			const mean = new Map(
				STAGES.map((stage) => {
					const row = z.object({ ms: z.number().nullable() }).parse(
						db
							.prepare(
								`SELECT avg(ms) AS ms FROM (SELECT ms FROM history
									WHERE stage = ? AND ms > 0 ORDER BY at DESC LIMIT ?)`,
							)
							.get(stage, RECENT_RUNS),
					);
					return [stage, row.ms];
				}),
			);
			const known = [...mean.values()].some((ms) => ms !== null);
			let leftMs = 0;
			for (const { stage, count } of waiting) {
				const from = STAGES.findIndex((name) => name === stage);
				for (const later of STAGES.slice(Math.max(from, 0))) {
					leftMs += (mean.get(later) ?? 0) * count;
				}
			}
			return {
				stages,
				batches,
				jobs,
				paused,
				leftMs: known ? leftMs : null,
			};
		},
	};
};
