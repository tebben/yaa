import { existsSync } from "node:fs";
import { rm } from "node:fs/promises";
import { join } from "node:path";
import type { Block, ModelState } from "@yaa/contracts/kb";
import {
	type Description,
	describePrompt,
	description,
	descriptionSchema,
	type Tagging,
} from "../enrich.ts";
import { ocrBlocks } from "../ocr.ts";
import { toInt8 } from "../vectors.ts";
import {
	type EmbeddingModel,
	type ModelSpec,
	type OcrModel,
	OFFERED,
	type OfferedModel,
	type RerankModel,
	runtimeFor,
	type TextModel,
} from "./catalog.ts";
import { download, type Fetch } from "./download.ts";
import { createLlamaServer, type LlamaServer } from "./llama-server.ts";

// Turns text into vectors for search: passages as they are, a query with
// the model's instruction.
export type Embedder = {
	// Names the vectors it makes; another model's are not comparable.
	model: string;
	name: string;
	dimensions: number;
	embed(
		texts: readonly string[],
		as: "query" | "passage",
	): Promise<Int8Array[]>;
};

// Reads a page drawn as a PNG into blocks.
export type PageReader = {
	model: string;
	name: string;
	read(png: Uint8Array): Promise<Block[]>;
};

// Reads a document's blocks and says its title, summary and language.
export type Describer = {
	model: string;
	name: string;
	// Tags are picked from those the space's documents already have.
	describe(blocks: readonly Block[], tagging: Tagging): Promise<Description>;
};

// Scores passages against a query, for the order search shows them in.
export type Reranker = {
	model: string;
	name: string;
	// Each text's score, in their order.
	rerank(query: string, texts: readonly string[]): Promise<number[]>;
};

export type Models = {
	list(): ModelState[];
	// Settles once the model and its runtime are downloaded and checked.
	download(id: string): Promise<void>;
	remove(id: string): Promise<void>;
	// The embedding model, once it is downloaded.
	embedder(): Embedder | undefined;
	// The OCR model a space's choice names, if it is downloaded: "default"
	// for the first one that is, "off" for none, or a model's id.
	reader(choice: string): PageReader | undefined;
	// The summary model a space's choice names, the same way.
	describer(choice: string): Describer | undefined;
	// The reranker, once it is downloaded.
	reranker(): Reranker | undefined;
	close(): void;
};

// Whether a space's engine choice names this model.
const chosen = (model: ModelSpec, choice: string) =>
	choice === "default" || choice === model.id;

// How long a model stays loaded without a request.
const IDLE_MS = 5 * 60_000;
// How often a download reports progress.
const PROGRESS_MS = 250;

type Download = { received: number; abort: AbortController };

type Entry = {
	spec: ModelSpec;
	downloading: (Download & { done: Promise<void> }) | undefined;
	failed: string | undefined;
	server: LlamaServer | undefined;
};

// The models the KB downloads into `dir` and runs, one llama-server each
// (docs/spec/16-knowledge-base.md, Model runtime).
export const createModels = ({
	dir,
	onChange,
	fetch = globalThis.fetch,
	platform = process.platform,
	arch = process.arch,
	offered = OFFERED,
}: {
	dir: string;
	onChange(): void;
	fetch?: Fetch;
	platform?: string;
	arch?: string;
	offered?: readonly OfferedModel[];
}): Models => {
	const runtime = runtimeFor(platform, arch);
	const runtimePath = join(dir, runtime.name);
	const entries = new Map<string, Entry>(
		offered.map((spec) => [
			spec.id,
			{ spec, downloading: undefined, failed: undefined, server: undefined },
		]),
	);
	const files = (spec: ModelSpec) =>
		spec.projector === null ? [spec.weights] : [spec.weights, spec.projector];
	const pathOf = (name: string) => join(dir, name);
	const ready = (spec: ModelSpec) =>
		existsSync(runtimePath) &&
		files(spec).every((file) => existsSync(pathOf(file.name)));
	const entry = (id: string): Entry => {
		const found = entries.get(id);
		if (found === undefined) throw new Error(`No model ${id}`);
		return found;
	};

	const state = ({ spec, downloading, failed }: Entry): ModelState => {
		const total = (all: boolean) =>
			files(spec)
				.filter((file) => all || !existsSync(pathOf(file.name)))
				.reduce((sum, file) => sum + file.bytes, 0) +
			(all || !existsSync(runtimePath) ? runtime.bytes : 0);
		const base = {
			id: spec.id,
			name: spec.name,
			purpose: spec.purpose,
			bytes: total(false),
		};
		if (downloading !== undefined) {
			// What is there already counts while the rest downloads.
			return {
				...base,
				bytes: total(true),
				state: "downloading",
				received: downloading.received,
				error: null,
			};
		}
		if (ready(spec))
			return { ...base, state: "ready", received: 0, error: null };
		return {
			...base,
			state: failed === undefined ? "absent" : "failed",
			received: 0,
			error: failed ?? null,
		};
	};

	const fetchAll = async (spec: ModelSpec, current: Download) => {
		let last = 0;
		let before = 0;
		const report = (received: number) => {
			current.received = before + received;
			if (Date.now() - last > PROGRESS_MS) {
				last = Date.now();
				onChange();
			}
		};
		const signal = current.abort.signal;
		for (const artifact of [runtime, ...files(spec)]) {
			await download({ artifact, dir, fetch, signal, onProgress: report });
			before += artifact.bytes;
		}
	};

	const serve = (current: Entry): LlamaServer => {
		current.server ??= createLlamaServer({
			program: join(runtimePath, runtime.program),
			args: current.spec.args({
				weights: pathOf(current.spec.weights.name),
				projector:
					current.spec.projector === null
						? null
						: pathOf(current.spec.projector.name),
			}),
			idleMs: IDLE_MS,
		});
		return current.server;
	};

	return {
		list: () => [...entries.values()].map(state),
		download(id) {
			const current = entry(id);
			if (current.downloading !== undefined) return current.downloading.done;
			current.failed = undefined;
			const progress: Download = { received: 0, abort: new AbortController() };
			const done = fetchAll(current.spec, progress)
				.catch((error: unknown) => {
					if (!progress.abort.signal.aborted) {
						current.failed =
							error instanceof Error ? error.message : String(error);
					}
					throw error;
				})
				.finally(() => {
					current.downloading = undefined;
					onChange();
				});
			current.downloading = Object.assign(progress, { done });
			onChange();
			return done;
		},
		async remove(id) {
			const current = entry(id);
			current.downloading?.abort.abort();
			current.server?.stop();
			current.server = undefined;
			current.failed = undefined;
			for (const file of files(current.spec)) {
				await rm(pathOf(file.name), { force: true });
			}
			// The runtime goes with the last model that needs it.
			if (![...entries.values()].some(({ spec }) => ready(spec))) {
				await rm(runtimePath, { recursive: true, force: true });
			}
			onChange();
		},
		embedder() {
			const spec = offered.find(
				(model): model is EmbeddingModel =>
					model.purpose === "embedding" && ready(model),
			);
			if (spec === undefined) return undefined;
			const server = serve(entry(spec.id));
			return {
				model: spec.id,
				name: spec.name,
				dimensions: spec.dimensions,
				embed: async (texts, as) => {
					const input =
						as === "query"
							? texts.map((text) => `${spec.queryPrefix}${text}`)
							: texts;
					return (await server.embed(input)).map(toInt8);
				},
			};
		},
		reader(choice) {
			const spec = offered.find(
				(model): model is OcrModel =>
					model.purpose === "ocr" && chosen(model, choice) && ready(model),
			);
			if (spec === undefined) return undefined;
			const server = serve(entry(spec.id));
			return {
				model: spec.id,
				name: spec.name,
				read: async (png) =>
					ocrBlocks(spec.output, await server.read(png, spec.prompt)),
			};
		},
		reranker() {
			const spec = offered.find(
				(model): model is RerankModel =>
					model.purpose === "rerank" && ready(model),
			);
			if (spec === undefined) return undefined;
			const server = serve(entry(spec.id));
			return {
				model: spec.id,
				name: spec.name,
				rerank: (query, texts) => server.rerank(query, texts),
			};
		},
		describer(choice) {
			const spec = offered.find(
				(model): model is TextModel =>
					model.purpose === "text" && chosen(model, choice) && ready(model),
			);
			if (spec === undefined) return undefined;
			const server = serve(entry(spec.id));
			return {
				model: spec.id,
				name: spec.name,
				describe: async (blocks, tagging) =>
					description.parse(
						JSON.parse(
							await server.write(
								describePrompt(blocks, tagging),
								descriptionSchema(tagging),
							),
						),
					),
			};
		},
		close() {
			for (const current of entries.values()) {
				current.downloading?.abort.abort();
				current.server?.stop();
			}
		},
	};
};
