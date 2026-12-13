import { basename } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import type {
	Activity,
	DocumentKind,
	Job,
	SpaceSettings,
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
export const PIPELINE_VERSION = 2;

const jobRow = z.object({
	document: z.number(),
	title: z.string(),
	stage: z.string(),
	state: z.enum(["queued", "running", "failed"]),
	error: z.string().nullable(),
	at: z.number(),
});

const nextRow = z.object({
	document: z.number(),
	stage: z.enum(STAGES),
	hash: z.string(),
	file_name: z.string().nullable(),
});

const decoder = new TextDecoder();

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
					? `, ${found.scanned.length} without text left for OCR`
					: "";
			return {
				...found,
				note: `text layer, ${found.pages ?? 0} pages${scanned}`,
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
				note: "an image, left for OCR",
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

export type Pipeline = {
	// Queues the document from the first stage.
	queue(document: number): void;
	// Queues these documents from a later stage, unless they wait already.
	queueFrom(stage: Stage, documents: readonly number[]): void;
	// Runs queued jobs one at a time until none is left; one run at a time.
	run(): Promise<void>;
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
	// A run was asked for while one ran: it looks again before it ends.
	let again = false;

	const record = (document: number, stage: Stage, note: string, ms: number) =>
		db
			.prepare(
				"INSERT INTO history (document, stage, at, note, ms) VALUES (?, ?, ?, ?, ?)",
			)
			.run(document, stage, now(), note, ms);

	const advance = (document: number, stage: Stage) => {
		const next = STAGES[STAGES.indexOf(stage) + 1];
		if (next === undefined) {
			db.prepare("DELETE FROM jobs WHERE document = ?").run(document);
			onDone(document);
		} else {
			db.prepare(
				"UPDATE jobs SET stage = ?, state = 'queued', error = NULL, at = ? WHERE document = ?",
			).run(next, now(), document);
		}
	};

	// Embeds the chunks that have no vector yet, a batch at a time, so a quit
	// halfway keeps what was done.
	const embed = async (document: number): Promise<string> => {
		let embedded = 0;
		let name: string | undefined;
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
		}
		if (name === undefined)
			return "skipped: no embedding model, so keywords only";
		return `${embedded} ${embedded === 1 ? "passage" : "passages"} embedded with ${name}`;
	};

	// Reads the pages with no text, one at a time, so a quit halfway keeps
	// what was read. Without a model, or with OCR off for the space, they
	// wait.
	const ocr = async (
		document: number,
		space: string,
		kind: DocumentKind,
		hash: string,
	): Promise<string> => {
		const pages = documents.ocrPages(document);
		if (pages.length === 0) return "no pages to read";
		const { reader: engine, waitingFor } = engines(space);
		const waiting = `${pages.length} ${pages.length === 1 ? "page waits" : "pages wait"} ${waitingFor}`;
		if (engine === undefined) return waiting;
		const bytes = blobs.read(hash);
		for (const page of pages) {
			const blocks = await engine.read(await pageImage(kind, bytes, page));
			documents.addPage(document, page, blocks);
		}
		return `${pages.length} ${pages.length === 1 ? "page" : "pages"} read with ${engine.name}`;
	};

	// Rules first; the space's summary model, if it has one, writes the
	// title, summary and language over them and adds tags. If it fails, the rules' stand, the history
	// says why, and the model tries again when the KB next opens.
	const enrichDocument = async (id: number): Promise<string> => {
		const document = documents.require(id);
		const fileName =
			document.sourceUri === null
				? document.title
				: basename(document.sourceUri);
		const blocks = documents.blocks(id);
		const {
			settings: { vocabulary },
			dismissed,
			describer: model,
		} = engines(document.space);
		const rules = enrich({ fileName, blocks, vocabulary });
		let found = rules;
		let by = "by rules";
		let described: string | null = null;
		if (model !== undefined && blocks.length > 0) {
			try {
				found = withDescription(
					rules,
					await model.describe(blocks, vocabulary),
					{ vocabulary, dismissed },
				);
				by = `by ${model.name}`;
				described = model.model;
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
		return what.length === 0 ? "nothing found" : `${what.join(", ")}, ${by}`;
	};

	const runStage = async (job: z.infer<typeof nextRow>): Promise<string> => {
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
				return found.note;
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
							),
							chunk.pageFrom,
							chunk.pageTo,
							PIPELINE_VERSION,
						);
					});
				});
				return `${chunks.length} ${chunks.length === 1 ? "passage" : "passages"}, indexed for keyword search`;
			}
			case "ocr":
				return ocr(job.document, space, kind, job.hash);
			case "embed":
				return embed(job.document);
		}
		throw new Error(`Unknown stage ${job.stage}`);
	};

	const step = async (): Promise<boolean> => {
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
			const note = await runStage(job);
			record(job.document, job.stage, note, performance.now() - started);
			advance(job.document, job.stage);
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			db.prepare(
				"UPDATE jobs SET state = 'failed', error = ?, at = ? WHERE document = ?",
			).run(message, now(), job.document);
			record(job.document, job.stage, `failed: ${message}`, 0);
		}
		onChange();
		return true;
	};

	return {
		queue(document) {
			db.prepare(
				`INSERT INTO jobs (document, stage, state, error, at) VALUES (?, ?, 'queued', NULL, ?)
				ON CONFLICT (document) DO UPDATE SET stage = excluded.stage, state = 'queued', error = NULL, at = excluded.at`,
			).run(document, STAGES[0], now());
		},
		queueFrom(stage, list) {
			const insert = db.prepare(
				`INSERT INTO jobs (document, stage, state, error, at) VALUES (?, ?, 'queued', NULL, ?)
				ON CONFLICT (document) DO NOTHING`,
			);
			inTransaction(db, () => {
				for (const document of list) insert.run(document, stage, now());
			});
		},
		run() {
			if (running !== undefined) again = true;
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
		outdated() {
			return db
				.prepare(
					"SELECT DISTINCT document AS id FROM chunks WHERE pipeline < ?",
				)
				.all(PIPELINE_VERSION)
				.map((raw) => z.object({ id: z.number() }).parse(raw).id);
		},
		activity() {
			const jobs: Job[] = db
				.prepare(
					`SELECT j.document, d.title, j.stage, j.state, j.error, j.at FROM jobs j
					JOIN documents d ON d.id = j.document ORDER BY j.at DESC`,
				)
				.all()
				.map((raw) => jobRow.parse(raw));
			const stages: Record<string, number> = {};
			for (const stage of STAGES) stages[stage] = 0;
			for (const job of jobs) {
				if (job.state !== "failed") {
					stages[job.stage] = (stages[job.stage] ?? 0) + 1;
				}
			}
			return {
				stages,
				running: jobs.filter((job) => job.state === "running"),
				failed: jobs.filter((job) => job.state === "failed"),
			};
		},
	};
};
