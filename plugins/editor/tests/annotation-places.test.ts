import { snippetAt } from "@yaa/contracts/annotation-anchor";
import type { Annotation } from "@yaa/contracts/annotations";
import { describe, expect, it } from "vitest";
import { placeAnnotations, selectedLines } from "../annotation-places.ts";

const lines = ["one", "two", "three"];
const anchor = {
	scope: "lines",
	path: "a.txt",
	source: "worktree",
	startLine: 2,
	endLine: 2,
	snippet: snippetAt(lines, 2, 2),
} as const;
const annotation: Annotation = {
	id: "1",
	anchor,
	author: { kind: "you" },
	text: "Say deux",
	state: "open",
	stale: false,
	replies: [],
	pick: "no",
	unread: false,
	at: 0,
};
const text = { path: "a.txt", source: "worktree", exact: true } as const;
const place = (shown: string[], exact = true, one = annotation) =>
	placeAnnotations([one], { ...text, exact }, shown, new Map());

describe("placeAnnotations", () => {
	it("places an annotation where the text has its lines", () => {
		expect(place(["zero", ...lines])).toMatchObject([
			{ startLine: 3, endLine: 3, stale: false },
		]);
	});

	it("keeps a lost one where it was, only in the text core anchors to", () => {
		expect(place(["one"])).toMatchObject([{ startLine: 1, stale: true }]);
		expect(place(["one"], false)).toEqual([]);
	});

	it("leaves out resolved ones and those of another text", () => {
		expect(place(lines, true, { ...annotation, state: "resolved" })).toEqual(
			[],
		);
		expect(
			place(lines, true, {
				...annotation,
				anchor: { ...anchor, source: "head" },
			}),
		).toEqual([]);
		expect(
			place(lines, true, {
				...annotation,
				anchor: { ...anchor, path: "b.txt" },
			}),
		).toEqual([]);
		expect(
			place(lines, true, {
				...annotation,
				anchor: { ...anchor, source: { commit: "abcd" } },
			}),
		).toEqual([]);
		expect(
			placeAnnotations(
				[{ ...annotation, anchor: { ...anchor, source: { commit: "abcd" } } }],
				{ ...text, source: { commit: "abcd" } },
				lines,
				new Map(),
			),
		).toHaveLength(1);
	});
});

describe("selectedLines", () => {
	it("leaves out a line the selection only reaches the start of", () => {
		const selection = { startLineNumber: 2, endLineNumber: 4, endColumn: 1 };
		expect(selectedLines(selection)).toEqual({ startLine: 2, endLine: 3 });
		expect(selectedLines({ ...selection, endColumn: 2 }).endLine).toBe(4);
		expect(selectedLines({ ...selection, endLineNumber: 2 }).endLine).toBe(2);
	});
});
