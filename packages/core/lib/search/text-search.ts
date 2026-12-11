import type { Logger } from "@yaa/contracts/log";
import type {
	TextMatch,
	TextQuery,
	TextSearchResult,
} from "@yaa/contracts/text-search";
import type { Machine } from "../machine/machine.ts";
import { createBatcher } from "./batcher.ts";
import { createOutputReader } from "./parse-output.ts";
import { ripgrepArguments } from "./ripgrep-arguments.ts";

const LIMIT = 2000;
const TIMEOUT_MS = 10_000;
// Matches go out when this many are found, or this long after the first.
const BATCH_SIZE = 100;
const BATCH_MS = 50;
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

// Which search: a plugin's in a worktree, numbered by the plugin's view.
type SearchAt = { plugin: string; worktree: string; search: number };
type FoundMatches = SearchAt & { matches: TextMatch[] };

// Text search with the bundled ripgrep (docs/decisions/0045-bundled-ripgrep.md).
export const createTextSearch = ({
	machineAt,
	rgPath,
	log,
	limit = LIMIT,
	batchSize = BATCH_SIZE,
	batchMs = BATCH_MS,
	timeoutMs = TIMEOUT_MS,
}: {
	// The machine a folder is on, and ripgrep there.
	machineAt(folder: string): Pick<Machine, "start">;
	rgPath(folder: string): string;
	log: Logger;
	limit?: number;
	batchSize?: number;
	batchMs?: number;
	timeoutMs?: number;
}) => {
	// What ends the search running for each plugin and worktree.
	const running = new Map<string, () => void>();

	const listeners = new Set<(found: FoundMatches) => void>();

	// While it runs, the listeners get the matches as they are found.
	const search = (
		at: SearchAt,
		folder: string,
		query: TextQuery,
	): Promise<TextSearchResult> => {
		const key = `${at.plugin} ${at.worktree}`;
		running.get(key)?.();
		return new Promise((resolve, reject) => {
			const child = machineAt(folder).start(
				rgPath(folder),
				ripgrepArguments(query),
				{
					cwd: folder,
				},
			);
			child.stdin.end();
			const output = createOutputReader(limit);
			const batches = createBatcher<TextMatch>({
				size: batchSize,
				delayMs: batchMs,
				send: (matches) => {
					for (const listener of listeners) listener({ ...at, matches });
				},
			});
			let errors = "";
			let done = false;
			// Settles the search once, and ends ripgrep if it still runs.
			const finish = (settle: () => void) => {
				if (done) return;
				done = true;
				clearTimeout(timer);
				batches.cancel();
				if (running.get(key) === supersede) running.delete(key);
				child.kill();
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
				batches.add(output.take());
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
			// After the output is read. 1 says nothing matched; 2 that something
			// went wrong, which may leave matches, as an unreadable file does.
			void child.ended.then(({ code, failed }) => {
				if (failed !== undefined) {
					fail(new Error(failed));
					return;
				}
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

	return {
		search,
		onMatches(listener: (found: FoundMatches) => void) {
			listeners.add(listener);
		},
	};
};

export type TextSearch = ReturnType<typeof createTextSearch>;
