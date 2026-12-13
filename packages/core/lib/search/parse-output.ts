import type { TextMatch } from "@yaa/contracts/text-search";
import * as z from "zod";
import { excerptOf } from "./excerpt.ts";

// A line with more matches than this, such as a minified one, has the rest
// left unmarked, so a result stays small enough to send.
const MAX_RANGES = 1000;

// Text that is not UTF-8 comes as base64 `bytes` in place of `text`.
const data = z.union([
	z.object({ text: z.string() }),
	z.object({ bytes: z.string() }),
]);

// The messages of `rg --json` that matter here.
const message = z.discriminatedUnion("type", [
	z.object({ type: z.literal("begin") }),
	z.object({
		type: z.literal("match"),
		data: z.object({
			path: data,
			lines: data,
			line_number: z.number(),
			// Byte offsets in `lines`, in order.
			submatches: z.array(z.object({ start: z.number(), end: z.number() })),
		}),
	}),
	z.object({ type: z.literal("context") }),
	z.object({
		type: z.literal("end"),
		data: z.object({ binary_offset: z.number().nullable() }),
	}),
	z.object({ type: z.literal("summary") }),
]);

const utf8Length = (code: number) => {
	if (code < 0x80) return 1;
	if (code < 0x800) return 2;
	return code < 0x10000 ? 3 : 4;
};

// Turns byte offsets in the text's UTF-8 into UTF-16 offsets in the text.
// The offsets have to be asked for in order.
const utf16Offsets = (text: string) => {
	let bytes = 0;
	let units = 0;
	return (offset: number) => {
		while (bytes < offset) {
			const code = text.codePointAt(units);
			if (code === undefined) break;
			bytes += utf8Length(code);
			units += code > 0xffff ? 2 : 1;
		}
		return units;
	};
};

// ripgrep names a file from `.`, with the system's separator, which its
// JSON output keeps even with --path-separator: `.\sub\a.ts` on Windows.
// A worktree path is written with `/` everywhere.
const worktreePath = (found: string) =>
	found.startsWith(".\\")
		? found.slice(2).replaceAll("\\", "/")
		: found.replace(/^\.\//, "");

const matchOf = ({
	path,
	lines,
	line_number,
	submatches,
}: Extract<z.infer<typeof message>, { type: "match" }>["data"]):
	| TextMatch
	| undefined => {
	if (!("text" in path) || !("text" in lines)) return undefined;
	const line = lines.text.replace(/\r?\n$/, "");
	const at = utf16Offsets(line);
	const found = submatches.slice(0, MAX_RANGES).map(({ start, end }) => ({
		start: at(start),
		end: at(end),
	}));
	const first = found[0] ?? { start: 0, end: 0 };
	// An empty match, as of `^`, has nothing to mark.
	const ranges = found.filter(({ start, end }) => start < end);
	return {
		path: worktreePath(path.text),
		line: line_number,
		column: first.start + 1,
		length: first.end - first.start,
		...excerptOf(line, ranges.length > 0 ? ranges : [first]),
		ranges,
	};
};

// Reads ripgrep's output line by line, keeping up to `limit` matching lines
// and one more, which tells that there were more. A file's lines are kept
// once ripgrep is done with it, so that a file that turns out to be binary
// is left out whole. Entries that are not UTF-8 are skipped.
export const createOutputReader = (limit: number) => {
	const matches: TextMatch[] = [];
	// How many of `matches` `take` gave out.
	let taken = 0;
	let file: TextMatch[] = [];
	let summarized = false;
	const full = () => matches.length > limit;
	return {
		read(line: string) {
			const read = message.parse(JSON.parse(line));
			if (read.type === "match") {
				if (file.length > limit) return;
				const match = matchOf(read.data);
				if (match !== undefined) file.push(match);
			} else if (read.type === "end") {
				if (read.data.binary_offset === null) {
					matches.push(...file.slice(0, limit + 1 - matches.length));
				}
				file = [];
			} else if (read.type === "summary") summarized = true;
		},
		// No more matches are needed.
		get full() {
			return full();
		},
		// ripgrep got as far as searching, and did not reject its arguments.
		get searched() {
			return summarized;
		},
		get count() {
			return matches.length;
		},
		// The matches kept since the last call, in the order they came, up to
		// the limit.
		take() {
			const fresh = matches.slice(taken, limit);
			taken = Math.max(taken, Math.min(matches.length, limit));
			return fresh;
		},
		// What was kept, sorted by path and line.
		result() {
			return {
				kind: "matches" as const,
				matches: matches.slice(0, limit).sort((a, b) => {
					if (a.path === b.path) return a.line - b.line;
					return a.path < b.path ? -1 : 1;
				}),
				truncated: full(),
			};
		},
	};
};
