import { type ChildProcess, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createServer } from "node:net";
import { dirname } from "node:path";
import * as z from "zod";

const STARTUP_MS = 120_000;
const POLL_MS = 250;
// What is kept of its error output, to say why it stopped.
const TAIL_LINES = 20;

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
	stop(): void;
};

type Running = { child: ChildProcess; url: string; key: string };

// One `llama-server` serving one model (docs/spec/16-knowledge-base.md, Model
// runtime). It starts on the first request, listens on loopback with a key
// only this process knows, and stops after `idleMs` without one. If it
// exits, the next request starts it again.
export const createLlamaServer = ({
	program,
	model,
	args,
	idleMs,
}: {
	program: string;
	model: string;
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
				"--model",
				model,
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

	return {
		async embed(texts) {
			if (texts.length === 0) return [];
			clearTimeout(idle);
			starting ??= start();
			const { url, key } = await starting;
			try {
				const response = await fetch(`${url}/v1/embeddings`, {
					method: "POST",
					headers: {
						authorization: `Bearer ${key}`,
						"content-type": "application/json",
					},
					body: JSON.stringify({ input: texts }),
				});
				if (!response.ok) {
					throw new Error(
						`llama-server answered ${response.status}: ${await response.text()}`,
					);
				}
				const { data } = embeddings.parse(await response.json());
				return data
					.toSorted((a, b) => a.index - b.index)
					.map((item) => item.embedding);
			} finally {
				clearTimeout(idle);
				idle = setTimeout(stop, idleMs);
			}
		},
		stop,
	};
};
