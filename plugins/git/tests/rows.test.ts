import type { GitChange } from "@yaa/contracts/worktree-files";
import { describe, expect, it } from "vitest";
import { changeRows, compactFolder } from "../rows.ts";

const changes: GitChange[] = [
	{ path: "src/a.ts", staged: "modified", unstaged: null },
	{ path: "z.ts", staged: null, unstaged: "modified" },
	{ path: "src/deep/lib/c.ts", staged: null, unstaged: "modified" },
	{ path: "src/deep/lib/b.ts", staged: null, unstaged: "untracked" },
];
const open = () => true;
const shape = (rows: ReturnType<typeof changeRows>) =>
	rows.map(({ depth, label }) => `${depth} ${label}`);

describe("change rows", () => {
	it("puts a section's folders first and joins single-folder chains", () => {
		const rows = changeRows(changes, "unstaged", true, open);
		expect(shape(rows)).toEqual([
			"0 src/deep/lib",
			"1 b.ts",
			"1 c.ts",
			"0 z.ts",
		]);
		expect(rows[0]?.paths).toEqual(["src/deep/lib/c.ts", "src/deep/lib/b.ts"]);
	});

	it("hides what is in a closed folder", () => {
		const rows = changeRows(
			changes,
			"unstaged",
			true,
			(folder) => folder !== "src/deep/lib",
		);
		expect(shape(rows)).toEqual(["0 src/deep/lib", "0 z.ts"]);
	});

	it("lists files by path, each with its folder apart", () => {
		expect(changeRows(changes, "staged", false, open)).toMatchObject([
			{ label: "a.ts", directory: "src", status: "modified", depth: 0 },
		]);
	});

	it("names a nested repository by its folder", () => {
		const nested: GitChange[] = [
			{ path: "vendor/repo/", staged: null, unstaged: "untracked" },
		];
		expect(changeRows(nested, "unstaged", false, open)).toMatchObject([
			{ label: "repo", directory: "vendor" },
		]);
	});
});

describe("compactFolder", () => {
	it("keeps single folders as-is and abbreviates nested paths to the immediate parent", () => {
		expect(compactFolder("")).toBe("");
		expect(compactFolder("src")).toBe("src");
		expect(compactFolder("apps/desktop/scripts")).toBe("…/scripts");
	});
});
