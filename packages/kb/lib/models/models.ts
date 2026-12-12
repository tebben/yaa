import { existsSync } from "node:fs";
import { rm } from "node:fs/promises";
import { join } from "node:path";
import type { ModelState } from "@yaa/contracts/kb";
import { toInt8 } from "../vectors.ts";
import { EMBEDDING_MODEL, runtimeFor } from "./catalog.ts";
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

export type Models = {
	list(): ModelState[];
	// Settles once the model and its runtime are downloaded and checked.
	download(id: string): Promise<void>;
	remove(id: string): Promise<void>;
	// The embedding model, once it is downloaded.
	embedder(): Embedder | undefined;
	close(): void;
};

// How long a model stays loaded without a request.
const IDLE_MS = 5 * 60_000;
// How often a download reports progress.
const PROGRESS_MS = 250;

type Download = { received: number; abort: AbortController };

// The models the KB downloads into `dir` and runs (docs/spec/16-knowledge-base.md,
// Model runtime). In K1 that is the embedding model.
export const createModels = ({
	dir,
	onChange,
	fetch = globalThis.fetch,
	platform = process.platform,
	arch = process.arch,
}: {
	dir: string;
	onChange(): void;
	fetch?: Fetch;
	platform?: string;
	arch?: string;
}): Models => {
	const runtime = runtimeFor(platform, arch);
	const model = EMBEDDING_MODEL;
	const runtimePath = join(dir, runtime.name);
	const modelPath = join(dir, model.file.name);
	let downloading: (Download & { done: Promise<void> }) | undefined;
	let failed: string | undefined;
	let server: LlamaServer | undefined;
	let embedder: Embedder | undefined;

	const ready = () => existsSync(runtimePath) && existsSync(modelPath);
	const requireModel = (id: string) => {
		if (id !== model.id) throw new Error(`No model ${id}`);
	};

	const state = (): ModelState => {
		const runtimeBytes = existsSync(runtimePath) ? 0 : runtime.bytes;
		const base = {
			id: model.id,
			name: model.name,
			purpose: "embedding" as const,
			bytes: model.file.bytes + runtimeBytes,
		};
		if (downloading !== undefined) {
			return {
				...base,
				// The runtime counts while it downloads too.
				bytes: model.file.bytes + runtime.bytes,
				state: "downloading",
				received: downloading.received,
				error: null,
			};
		}
		if (ready()) return { ...base, state: "ready", received: 0, error: null };
		return {
			...base,
			state: failed === undefined ? "absent" : "failed",
			received: 0,
			error: failed ?? null,
		};
	};

	const fetchAll = async (current: Download) => {
		let last = 0;
		const report = (received: number) => {
			current.received = received;
			if (Date.now() - last > PROGRESS_MS) {
				last = Date.now();
				onChange();
			}
		};
		const signal = current.abort.signal;
		await download({
			artifact: runtime,
			dir,
			fetch,
			signal,
			onProgress: report,
		});
		await download({
			artifact: model.file,
			dir,
			fetch,
			signal,
			onProgress: (received) => report(runtime.bytes + received),
		});
	};

	return {
		list: () => [state()],
		download(id) {
			requireModel(id);
			if (downloading !== undefined) return downloading.done;
			failed = undefined;
			const current: Download = { received: 0, abort: new AbortController() };
			const done = fetchAll(current)
				.catch((error: unknown) => {
					if (!current.abort.signal.aborted) {
						failed = error instanceof Error ? error.message : String(error);
					}
					throw error;
				})
				.finally(() => {
					downloading = undefined;
					onChange();
				});
			downloading = Object.assign(current, { done });
			onChange();
			return done;
		},
		async remove(id) {
			requireModel(id);
			downloading?.abort.abort();
			server?.stop();
			server = undefined;
			embedder = undefined;
			failed = undefined;
			await rm(modelPath, { force: true });
			await rm(runtimePath, { recursive: true, force: true });
			onChange();
		},
		embedder() {
			if (embedder !== undefined || !ready()) return embedder;
			const running = createLlamaServer({
				program: join(runtimePath, runtime.program),
				model: modelPath,
				args: model.args,
				idleMs: IDLE_MS,
			});
			server = running;
			embedder = {
				model: model.id,
				name: model.name,
				dimensions: model.dimensions,
				embed: async (texts, as) => {
					const input =
						as === "query"
							? texts.map((text) => `${model.queryPrefix}${text}`)
							: texts;
					return (await running.embed(input)).map(toInt8);
				},
			};
			return embedder;
		},
		close() {
			downloading?.abort.abort();
			server?.stop();
		},
	};
};
