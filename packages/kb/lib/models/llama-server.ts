import { type ChildProcess, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createServer } from "node:net";
import { dirname } from "node:path";
import * as z from "zod";

const STARTUP_MS = 120_000;
const POLL_MS = 250;
// What is kept of its error output, to say why it stopped.
const TAIL_LINES = 20;

const completion = z.object({
	choices: z.array(z.object({ message: z.object({ content: z.string() }) })),
});

const reranked = z.object({
	results: z.array(
		z.object({ index: z.number().int(), relevance_score: z.number() }),
	),
});

const embeddings = z.object({
	data: z.array(
		z.object({ index: z.number(), embedding: z.array(z.number()) }),
	),
});

const freePort = () =>
	new Promise<number>((resolve, reject) => {
		const probe = createServer();
		probe.on("error", reject);
		probe.listen(0, "127.0.0.1", () => {
			const address = probe.address();
			probe.close(() => {
				if (address !== null && typeof address === "object") {
					resolve(address.port);
				} else reject(new Error("No free port"));
			});
		});
	});

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export type LlamaServer = {
	// The model's vectors for these texts, in their order, normalised.
	embed(texts: readonly string[]): Promise<number[][]>;
	// A reranker's score for each document against the query, in their
	// order: the match probability, from 0 to 1.
	rerank(query: string, documents: readonly string[]): Promise<number[]>;
	// A vision model's answer about a PNG, with an optional prompt, greedy.
	read(png: Uint8Array, prompt: string | null): Promise<string>;
	// A text model's answer to a prompt, held to a JSON schema.
	write(prompt: string, schema: unknown): Promise<string>;
	stop(): void;
};

// A page of dense text can run long.
const MAX_ANSWER_TOKENS = 4096;
// What a written answer, such as a summary, may take.
const MAX_WRITTEN_TOKENS = 512;

type Running = { child: ChildProcess; url: string; key: string };

// One `llama-server` serving one model (docs/spec/16-knowledge-base.md, Model
// runtime). It starts on the first request, listens on loopback with a key
// only this process knows, and stops after `idleMs` without one. If it
// exits, the next request starts it again.
export const createLlamaServer = ({
	program,
	args,
	idleMs,
}: {
	program: string;
	// What loads the model, from `ModelSpec.args`.
	args: readonly string[];
	idleMs: number;
}): LlamaServer => {
	let starting: Promise<Running> | undefined;
	let idle: NodeJS.Timeout | undefined;

	const start = async (): Promise<Running> => {
		const port = await freePort();
		const key = randomBytes(24).toString("hex");
		const child = spawn(
			program,
			[
				...args,
				"--host",
				"127.0.0.1",
				"--port",
				String(port),
				"--api-key",
				key,
				"--n-gpu-layers",
				"99",
				"--offline",
				"--no-webui",
			],
			{
				// Without a console window of its own on Windows.
				windowsHide: true,
				stdio: ["ignore", "ignore", "pipe"],
				// The Linux builds look for their libraries beside the program.
				env: {
					...process.env,
					LD_LIBRARY_PATH: [dirname(program), process.env["LD_LIBRARY_PATH"]]
						.filter(Boolean)
						.join(":"),
				},
			},
		);
		const tail: string[] = [];
		child.stderr?.on("data", (data: Buffer) => {
			tail.push(...data.toString().split("\n").filter(Boolean));
			tail.splice(0, Math.max(0, tail.length - TAIL_LINES));
		});
		let exited = false;
		child.on("exit", () => {
			exited = true;
			starting = undefined;
		});
		child.on("error", () => {
			exited = true;
			starting = undefined;
		});
		const url = `http://127.0.0.1:${port}`;
		const deadline = Date.now() + STARTUP_MS;
		while (!exited && Date.now() < deadline) {
			const ok = await fetch(`${url}/health`).then(
				(response) => response.ok,
				() => false,
			);
			if (ok) return { child, url, key };
			await sleep(POLL_MS);
		}
		child.kill();
		throw new Error(
			`llama-server did not start${tail.length > 0 ? `: ${tail.join("\n")}` : ""}`,
		);
	};

	const stop = () => {
		clearTimeout(idle);
		const current = starting;
		starting = undefined;
		void current?.then(
			({ child }) => child.kill(),
			() => undefined,
		);
	};

	// Posts to the server, starting it first if need be, and keeps it up
	// for `idleMs` after.
	const post = async (path: string, body: unknown): Promise<unknown> => {
		clearTimeout(idle);
		starting ??= start();
		const { url, key } = await starting;
		try {
			const response = await fetch(`${url}${path}`, {
				method: "POST",
				headers: {
					authorization: `Bearer ${key}`,
					"content-type": "application/json",
				},
				body: JSON.stringify(body),
			});
			if (!response.ok) {
				throw new Error(
					`llama-server answered ${response.status}: ${await response.text()}`,
				);
			}
			return await response.json();
		} finally {
			clearTimeout(idle);
			idle = setTimeout(stop, idleMs);
		}
	};

	return {
		async embed(texts) {
			if (texts.length === 0) return [];
			const { data } = embeddings.parse(
				await post("/v1/embeddings", { input: texts }),
			);
			return data
				.toSorted((a, b) => a.index - b.index)
				.map((item) => item.embedding);
		},
		async rerank(query, documents) {
			if (documents.length === 0) return [];
			const { results } = reranked.parse(
				await post("/v1/rerank", { query, documents }),
			);
			const scores = documents.map(() => 0);
			for (const { index, relevance_score } of results) {
				scores[index] = relevance_score;
			}
			return scores;
		},
		async read(png, prompt) {
			const image = {
				type: "image_url",
				image_url: {
					url: `data:image/png;base64,${Buffer.from(png).toString("base64")}`,
				},
			};
			const { choices } = completion.parse(
				await post("/v1/chat/completions", {
					messages: [
						{
							role: "user",
							content:
								prompt === null
									? [image]
									: [image, { type: "text", text: prompt }],
						},
					],
					temperature: 0,
					max_tokens: MAX_ANSWER_TOKENS,
				}),
			);
			return choices[0]?.message.content ?? "";
		},
		async write(prompt, schema) {
			const { choices } = completion.parse(
				await post("/v1/chat/completions", {
					messages: [{ role: "user", content: prompt }],
					response_format: {
						type: "json_schema",
						json_schema: { schema },
					},
					// Qwen's sampling for answers without thinking.
					temperature: 0.7,
					top_p: 0.8,
					top_k: 20,
					chat_template_kwargs: { enable_thinking: false },
					max_tokens: MAX_WRITTEN_TOKENS,
				}),
			);
			return choices[0]?.message.content ?? "";
		},
		stop,
	};
};
