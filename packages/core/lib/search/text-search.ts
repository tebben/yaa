import { spawn } from "node:child_process";
import { rgPath } from "@vscode/ripgrep";
import type { Logger } from "@yaa/contracts/log";
import type { TextQuery, TextSearchResult } from "@yaa/contracts/text-search";
import { createOutputReader } from "./parse-output.ts";
import { ripgrepArguments } from "./ripgrep-arguments.ts";

const LIMIT = 2000;
const TIMEOUT_MS = 10_000;
// Enough of ripgrep's complaints to say what is wrong.
const MAX_ERRORS = 4096;
const NEWLINE = 0x0a;

// Calls `listener` with each line of the stream's chunks. JSON may hold the
// other line separators raw, so `readline`, which splits at them, would
// break it.
const splitLines = (listener: (line: string) => void) => {
	let rest: Buffer[] = [];
	return (chunk: Buffer) => {
		let from = 0;
		for (
			let end = chunk.indexOf(NEWLINE);
			end >= 0;
			end = chunk.indexOf(NEWLINE, from)
		) {
			listener(Buffer.concat([...rest, chunk.subarray(from, end)]).toString());
			rest = [];
			from = end + 1;
		}
		if (from < chunk.length) rest.push(chunk.subarray(from));
	};
};

// Text search with the bundled ripgrep (docs/decisions/0045-bundled-ripgrep.md).
export const createTextSearch = ({
	log,
	limit = LIMIT,
	timeoutMs = TIMEOUT_MS,
}: {
	log: Logger;
	limit?: number;
	timeoutMs?: number;
}) => {
	// What ends the search running for each key.
	const running = new Map<string, () => void>();

	const search = (
		key: string,
		folder: string,
		query: TextQuery,
	): Promise<TextSearchResult> => {
		running.get(key)?.();
		return new Promise((resolve, reject) => {
			const child = spawn(rgPath, ripgrepArguments(query), {
				cwd: folder,
				stdio: ["ignore", "pipe", "pipe"],
			});
			const output = createOutputReader(limit);
			let errors = "";
			let done = false;
			// Settles the search once, and ends ripgrep if it still runs.
			const finish = (settle: () => void) => {
				if (done) return;
				done = true;
				clearTimeout(timer);
				if (running.get(key) === supersede) running.delete(key);
				child.kill("SIGKILL");
				settle();
			};
			const fail = (reason: Error) => finish(() => reject(reason));
			const supersede = () => finish(() => resolve({ kind: "superseded" }));
			running.set(key, supersede);
			const timer = setTimeout(
				() =>
					fail(new Error(`The search took more than ${timeoutMs / 1000} s`)),
				timeoutMs,
			);
			const read = splitLines((line) => {
				if (done) return;
				output.read(line);
				if (output.full) finish(() => resolve(output.result()));
			});
			child.stdout.on("data", (chunk: Buffer) => {
				try {
					read(chunk);
				} catch (error) {
					fail(new Error("Unexpected output from ripgrep", { cause: error }));
				}
			});
			child.stderr.on("data", (chunk: Buffer) => {
				if (errors.length < MAX_ERRORS) errors += chunk.toString();
			});
			child.on("error", fail);
			// After the output is read. 1 says nothing matched; 2 that something
			// went wrong, which may leave matches, as an unreadable file does.
			child.on("close", (code) => {
				const message = errors.slice(0, MAX_ERRORS).trim().replace(/^rg: /, "");
				if (code === 0 || code === 1) {
					finish(() => resolve(output.result()));
				} else if (code === 2 && output.count > 0) {
					finish(() => {
						log.warn("a search left files out", { folder, error: message });
						resolve(output.result());
					});
				} else if (code === 2 && !output.searched && query.regex) {
					finish(() => resolve({ kind: "invalid", message }));
				} else {
					fail(new Error(message || `ripgrep ended with ${code}`));
				}
			});
		});
	};

	return { search };
};

export type TextSearch = ReturnType<typeof createTextSearch>;
