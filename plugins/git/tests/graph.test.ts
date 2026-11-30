import { describe, expect, it } from "vitest";
import {
	age,
	commitPage,
	LANE_WIDTH,
	laneCount,
	lanesShown,
	laneX,
	layoutGraph,
} from "../graph.ts";

const commit = (hash: string, parents: string[], dashed = false) => ({
	hash,
	parents,
	dashed,
});
const moves = (edges: { from: number; to: number }[]) =>
	edges.map(({ from, to }) => `${from}-${to}`);

describe("layoutGraph", () => {
	it("keeps a branch in its lane and joins it at the commit it left from", () => {
		const rows = layoutGraph([
			commit("remote", ["base"], true),
			commit("local", ["base"]),
			commit("base", []),
		]);
		expect(rows.map((row) => row.lane)).toEqual([0, 1, 0]);
		expect(moves(rows[1]?.bottom ?? [])).toEqual(["0-0", "1-1"]);
		expect(moves(rows[2]?.top ?? [])).toEqual(["0-0", "1-0"]);
		expect(rows[2]?.top.map((edge) => edge.dashed)).toEqual([true, false]);
		expect(rows[2]?.bottom).toEqual([]);
		expect(laneCount(rows)).toBe(2);
	});

	it("starts a lane for a merged branch and reuses it once free", () => {
		const rows = layoutGraph([
			commit("merge", ["main", "side"]),
			commit("side", ["main"]),
			commit("main", ["root"]),
			commit("tip", ["root"]),
			commit("root", []),
		]);
		expect(moves(rows[0]?.bottom ?? [])).toEqual(["0-0", "0-1"]);
		expect(rows.map((row) => row.lane)).toEqual([0, 1, 0, 1, 0]);
		expect(rows[1]?.colour).not.toBe(rows[0]?.colour);
	});

	it("draws the lanes past the room in the last one", () => {
		expect(lanesShown(20, 400)).toBe(7);
		expect(lanesShown(2, 400)).toBe(2);
		expect(lanesShown(3, 0)).toBe(1);
		expect(laneX(9, 3)).toBe(3 * LANE_WIDTH);
	});
});

describe("commit text", () => {
	it("gives the age in its largest unit", () => {
		const minute = 60_000;
		expect(age(0, 30_000)).toBe("now");
		expect(age(0, 90 * minute)).toBe("1h");
		expect(age(0, 8 * 24 * 60 * minute)).toBe("1w");
	});

	it("links a commit on a known host, over HTTPS or SSH", () => {
		const url = "https://github.com/me/yaa/commit/abc";
		for (const remote of [
			"https://github.com/me/yaa.git",
			"git@github.com:me/yaa.git",
			"ssh://git@github.com:22/me/yaa",
		]) {
			expect(commitPage(remote, "abc")?.url).toBe(url);
		}
		expect(commitPage("git@gitlab.com:group/sub/yaa.git", "abc")?.url).toBe(
			"https://gitlab.com/group/sub/yaa/-/commit/abc",
		);
		expect(commitPage("git@example.com:me/yaa.git", "abc")).toBeUndefined();
		expect(commitPage("/srv/git/yaa.git", "abc")).toBeUndefined();
	});
});
