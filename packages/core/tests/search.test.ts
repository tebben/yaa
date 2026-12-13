import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { rgPath } from "@vscode/ripgrep";
import { createLogger } from "@yaa/contracts/log";
import type { TextQuery } from "@yaa/contracts/text-search";
import {
	afterAll,
	afterEach,
	beforeAll,
	describe,
	expect,
	it,
	vi,
} from "vitest";
import { localMachine } from "../machine.ts";
import {
	createBatcher,
	createOutputReader,
	createTextSearch,
	excerptOf,
	ripgrepArguments,
} from "../search.ts";

const query = (text: string, changes: Partial<TextQuery> = {}): TextQuery => ({
	text,
	matchCase: false,
	wholeWord: false,
	regex: false,
	hidden: true,
	ignored: false,
	...changes,
});

const at = (plugin = "test") => ({ plugin, worktree: "w", search: 1 });

describe("ripgrepArguments", () => {
	it("searches literally with smart case, hidden files in and .git out", () => {
		expect(ripgrepArguments(query("-x"))).toEqual([
			"--json",
			"--no-config",
			"--smart-case",
			"--fixed-strings",
			"--hidden",
			"--glob=!.git",
			"--max-filesize=10M",
			"-e",
			"-x",
			".",
		]);
	});

	it("follows the toggles", () => {
		const args = ripgrepArguments(
			query("a.b", {
				matchCase: true,
				wholeWord: true,
				regex: true,
				hidden: false,
				ignored: true,
			}),
		);
		expect(args).toContain("--case-sensitive");
		expect(args).toContain("--word-regexp");
		expect(args).toContain("--no-ignore");
		for (const left of ["--smart-case", "--fixed-strings", "--hidden"]) {
			expect(args).not.toContain(left);
		}
	});
});

const matched = (
	text: string,
	submatches: [number, number][],
	path = "./src/a.ts",
	line = 1,
) =>
	JSON.stringify({
		type: "match",
		data: {
			path: { text: path },
			lines: { text },
			line_number: line,
			submatches: submatches.map(([start, end]) => ({ start, end })),
		},
	});
const ended = (binary_offset: number | null = null) =>
	JSON.stringify({ type: "end", data: { binary_offset } });

describe("createOutputReader", () => {
	it("turns byte offsets into UTF-16 offsets past accents and emoji", () => {
		const reader = createOutputReader(10);
		// é is two bytes and one unit, 😀 four bytes and two units.
		reader.read(
			matched("héllo 😀 foo é foo\r\n", [
				[12, 15],
				[19, 22],
			]),
		);
		reader.read(ended());
		expect(reader.result().matches).toEqual([
			{
				path: "src/a.ts",
				line: 1,
				column: 10,
				length: 3,
				excerpt: "héllo 😀 foo é foo",
				highlights: [
					{ start: 9, end: 12 },
					{ start: 15, end: 18 },
				],
				ranges: [
					{ start: 9, end: 12 },
					{ start: 15, end: 18 },
				],
			},
		]);
	});

	it("writes a path ripgrep names with Windows' separator with /", () => {
		const reader = createOutputReader(10);
		reader.read(matched("a", [[0, 1]], ".\\src\\lib\\a.ts"));
		reader.read(matched("a", [[0, 1]], "./back\\slash.ts"));
		reader.read(ended());
		expect(reader.result().matches.map(({ path }) => path)).toEqual([
			"back\\slash.ts",
			"src/lib/a.ts",
		]);
	});

	it("leaves out binary files and entries that are not UTF-8", () => {
		const reader = createOutputReader(10);
		reader.read(matched("a", [[0, 1]]));
		reader.read(ended(120));
		reader.read(
			JSON.stringify({
				type: "match",
				data: {
					path: { bytes: "YQ==" },
					lines: { text: "a" },
					line_number: 1,
					submatches: [],
				},
			}),
		);
		reader.read(ended());
		expect(reader.result().matches).toEqual([]);
	});

	it("keeps up to the limit, sorted, and says when there were more", () => {
		const reader = createOutputReader(2);
		reader.read(matched("a", [[0, 1]], "./b", 2));
		reader.read(matched("a", [[0, 1]], "./b", 10));
		reader.read(ended());
		expect(reader.full).toBe(false);
		expect(reader.result().truncated).toBe(false);
		reader.read(matched("a", [[0, 1]], "./a"));
		reader.read(ended());
		expect(reader.full).toBe(true);
		const result = reader.result();
		expect(result.truncated).toBe(true);
		expect(result.matches.map(({ path, line }) => `${path}:${line}`)).toEqual([
			"b:2",
			"b:10",
		]);
	});
});

describe("createOutputReader.take", () => {
	it("gives each kept match once, in order, up to the limit", () => {
		const reader = createOutputReader(2);
		reader.read(matched("a", [[0, 1]], "./b", 1));
		expect(reader.take()).toEqual([]);
		reader.read(ended());
		expect(reader.take().map(({ line }) => line)).toEqual([1]);
		expect(reader.take()).toEqual([]);
		reader.read(matched("a", [[0, 1]], "./a", 2));
		reader.read(matched("a", [[0, 1]], "./a", 3));
		reader.read(ended());
		expect(reader.take().map(({ line }) => line)).toEqual([2]);
	});
});

describe("createBatcher", () => {
	afterEach(() => vi.useRealTimers());

	it("sends at the size, or the delay after the first item", () => {
		vi.useFakeTimers();
		const send = vi.fn();
		const batcher = createBatcher<number>({ size: 3, delayMs: 50, send });
		batcher.add([1, 2]);
		expect(send).not.toHaveBeenCalled();
		batcher.add([3, 4]);
		expect(send).toHaveBeenLastCalledWith([1, 2, 3, 4]);
		batcher.add([5]);
		vi.advanceTimersByTime(49);
		expect(send).toHaveBeenCalledTimes(1);
		vi.advanceTimersByTime(1);
		expect(send).toHaveBeenLastCalledWith([5]);
		expect(send).toHaveBeenCalledTimes(2);
	});

	it("sends nothing after it is cancelled", () => {
		vi.useFakeTimers();
		const send = vi.fn();
		const batcher = createBatcher<number>({ size: 3, delayMs: 50, send });
		batcher.add([1]);
		batcher.cancel();
		vi.advanceTimersByTime(100);
		expect(send).not.toHaveBeenCalled();
	});
});

describe("excerptOf", () => {
	it("drops the indentation, but never the match", () => {
		expect(excerptOf("\t\tfoo()", [{ start: 2, end: 5 }])).toEqual({
			excerpt: "foo()",
			highlights: [{ start: 0, end: 3 }],
		});
		expect(excerptOf("    x", [{ start: 2, end: 4 }]).excerpt).toBe("  x");
	});

	it("cuts a long line around the first match", () => {
		const line = `${"a".repeat(300)}needle${"b".repeat(300)}`;
		const { excerpt, highlights } = excerptOf(line, [{ start: 300, end: 306 }]);
		expect(excerpt.startsWith("…a")).toBe(true);
		expect(excerpt.endsWith("b…")).toBe(true);
		expect(excerpt.length).toBe(202);
		const [first] = highlights;
		expect(excerpt.slice(first?.start, first?.end)).toBe("needle");
	});

	it("starts shortly before a match far into a short line", () => {
		const line = `\tconst ${"a".repeat(60)} = needle;`;
		const at = line.indexOf("needle");
		const { excerpt, highlights } = excerptOf(line, [
			{ start: at, end: at + 6 },
		]);
		expect(excerpt).toBe(`…${"a".repeat(17)} = needle;`);
		expect(highlights).toEqual([{ start: 21, end: 27 }]);
	});

	it("does not split an emoji where it cuts", () => {
		const line = `${"a".repeat(260)}${"😀".repeat(100)}x`;
		const { excerpt } = excerptOf(line, [{ start: 301, end: 303 }]);
		expect(excerpt.isWellFormed()).toBe(true);
	});
});

describe("createTextSearch", () => {
	let root = "";
	const log = createLogger(() => undefined, "core");
	const search = createTextSearch({
		machineAt: () => localMachine,
		rgPath: () => rgPath,
		log,
	});
	const found = async (text: string, changes: Partial<TextQuery> = {}) => {
		const result = await search.search(at(), root, query(text, changes));
		if (result.kind !== "matches") throw new Error(result.kind);
		return result.matches.map(({ path }) => path);
	};

	beforeAll(async () => {
		root = await mkdtemp(join(tmpdir(), "yaa-search-"));
		const files = {
			".git/config": "needle",
			// With --no-ignore off, .gitignore only counts in a repository.
			".gitignore": "ignored.txt\n",
			".hidden": "needle",
			"ignored.txt": "needle",
			"sub/plain.txt": "a Needle\n-dash\nneedle\n",
			binary: "needle\0",
		};
		for (const [path, text] of Object.entries(files)) {
			await mkdir(dirname(join(root, path)), { recursive: true });
			await writeFile(join(root, path), text);
		}
	});

	afterAll(() => rm(root, { recursive: true, force: true }));

	it("searches hidden files, not ignored ones, binaries or .git", async () => {
		expect(await found("needle")).toEqual([
			".hidden",
			"sub/plain.txt",
			"sub/plain.txt",
		]);
		expect(await found("needle", { hidden: false })).toEqual([
			"sub/plain.txt",
			"sub/plain.txt",
		]);
		expect(await found("needle", { ignored: true })).toContain("ignored.txt");
		expect(await found("needle", { ignored: true })).not.toContain(
			".git/config",
		);
	});

	it("takes a query starting with - as text, and a capital as case", async () => {
		expect(await found("-dash")).toEqual(["sub/plain.txt"]);
		expect(await found("Needle")).toEqual(["sub/plain.txt"]);
		expect(await found("nothing here")).toEqual([]);
	});

	it("answers ripgrep's message for a bad expression", async () => {
		const result = await search.search(at(), root, query("(", { regex: true }));
		expect(result).toMatchObject({
			kind: "invalid",
			message: expect.stringContaining("unclosed group"),
		});
	});

	it("stops at the limit", async () => {
		const capped = createTextSearch({
			machineAt: () => localMachine,
			rgPath: () => rgPath,
			log,
			limit: 2,
		});
		const result = await capped.search(at(), root, query("needle"));
		expect(result).toMatchObject({ kind: "matches", truncated: true });
		expect(result.kind === "matches" && result.matches.length).toBe(2);
	});

	it("ends a search a newer one of its key takes over from", async () => {
		const first = search.search(at("same"), root, query("needle"));
		const other = search.search(at("other"), root, query("needle"));
		const second = search.search(at("same"), root, query("needle"));
		expect(await first).toEqual({ kind: "superseded" });
		expect((await other).kind).toBe("matches");
		expect((await second).kind).toBe("matches");
	});

	it("gives the listeners matches while it searches, the answer holding all", async () => {
		const streaming = createTextSearch({
			machineAt: () => localMachine,
			rgPath: () => rgPath,
			log,
			batchSize: 1,
		});
		const batches: unknown[] = [];
		streaming.onMatches((found) => batches.push(found));
		const result = await streaming.search(at(), root, query("needle"));
		const streamed = batches.flatMap(
			(found) => (found as { matches: unknown[] }).matches,
		);
		expect(batches[0]).toMatchObject({
			plugin: "test",
			worktree: "w",
			search: 1,
		});
		expect(streamed).toHaveLength(3);
		expect(result.kind === "matches" && result.matches).toHaveLength(3);
	});

	it("fails for a folder it cannot search", async () => {
		await expect(
			search.search(at(), join(root, "gone"), query("needle")),
		).rejects.toThrow();
	});
});
