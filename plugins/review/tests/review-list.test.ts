import type { Annotation } from "@yaa/contracts/annotations";
import { describe, expect, it } from "vitest";
import {
	applySuggestion,
	DEFAULT_FILTER,
	filterLabel,
	groupAnnotations,
	nextUnread,
	shows,
} from "../review-list.ts";

const lines = (
	path: string,
	startLine: number,
	text = ["b"],
): Annotation["anchor"] => ({
	scope: "lines",
	path,
	source: "worktree",
	startLine,
	endLine: startLine + text.length - 1,
	snippet: { before: [], lines: text, after: [] },
});

let at = 0;
const make = (extra: Partial<Annotation>): Annotation => ({
	id: String(++at),
	anchor: lines("a.ts", 1),
	author: { kind: "agent", name: "Claude" },
	text: "Body",
	state: "open",
	stale: false,
	replies: [],
	pick: "no",
	unread: false,
	at,
	...extra,
});

describe("the review list", () => {
	it("shows open ones of everyone at first, and says so", () => {
		expect(filterLabel(DEFAULT_FILTER)).toBe("Open · everyone");
		expect(shows(make({ state: "sent" }), DEFAULT_FILTER)).toBe(true);
		expect(shows(make({ state: "dismissed" }), DEFAULT_FILTER)).toBe(false);
		expect(shows(make({ published: { url: "u" } }), DEFAULT_FILTER)).toBe(
			false,
		);
	});

	it("groups findings by axis, Must first, and the rest after", () => {
		const could = make({ finding: { axis: "spec", weight: "could" } });
		const must = make({ finding: { axis: "spec", weight: "must" } });
		const bug = make({ finding: { axis: "correctness", weight: "must" } });
		const note = make({ author: { kind: "you" } });
		const theirs = make({ author: { kind: "reviewer", login: "ann" } });
		const groups = groupAnnotations(
			[could, must, bug, note, theirs],
			"axis",
			[],
		);
		expect(groups.map(({ title }) => title)).toEqual([
			"Spec",
			"Correctness",
			"Questions and notes",
			"Reviewers",
		]);
		expect(groups[0]?.items).toEqual([must, could]);
	});

	it("groups by file in the diff's order, by line, the whole change first", () => {
		const late = make({ anchor: lines("b.ts", 9) });
		const early = make({ anchor: lines("b.ts", 2) });
		const first = make({ anchor: lines("a.ts", 5) });
		const whole = make({ anchor: { scope: "change" } });
		const groups = groupAnnotations([late, early, first, whole], "file", [
			"b.ts",
			"a.ts",
		]);
		expect(groups.map(({ title }) => title)).toEqual([
			"Whole change",
			"b.ts",
			"a.ts",
		]);
		expect(groups[1]?.items).toEqual([early, late]);
	});

	it("steps through the unread ones, wrapping", () => {
		const a = make({ unread: true });
		const b = make({});
		const c = make({ unread: true });
		expect(nextUnread([a, b, c], a.id, 1)).toBe(c);
		expect(nextUnread([a, b, c], c.id, 1)).toBe(a);
		expect(nextUnread([a, b, c], a.id, -1)).toBe(c);
		expect(nextUnread([b], undefined, 1)).toBeUndefined();
	});

	it("applies a suggested change only where its lines still are", () => {
		const one = make({
			anchor: lines("a.ts", 2, ["two", "three"]),
			finding: { axis: "standards", weight: "could", suggestion: "2\n3\n3.5" },
		});
		expect(applySuggestion("one\ntwo\nthree\nfour", one)).toBe(
			"one\n2\n3\n3.5\nfour",
		);
		expect(applySuggestion("one\nTWO\nthree\nfour", one)).toBeUndefined();
	});
});
