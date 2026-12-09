import { describe, expect, it } from "vitest";
import {
	assignLabels,
	findMatches,
	LABEL_KEYS,
	type LabelCandidate,
} from "../flash-labels.ts";

const texts = (...lines: string[]) =>
	lines.map((text) => ({ text, lower: text.toLowerCase() }));

const candidate = (
	id: string,
	next: string,
	distance: number,
): LabelCandidate => ({ id, next, distance });

describe("findMatches", () => {
	it("finds every place in every text, ignoring case for a lower-case pattern", () => {
		expect(findMatches(texts("Tile tiles", "setTimeout"), "ti")).toEqual([
			{ text: 0, start: 0, end: 2, next: "l" },
			{ text: 0, start: 5, end: 7, next: "l" },
			{ text: 1, start: 3, end: 5, next: "m" },
		]);
	});

	it("matches case once the pattern has a capital", () => {
		expect(findMatches(texts("Tile tiles"), "Ti")).toEqual([
			{ text: 0, start: 0, end: 2, next: "l" },
		]);
	});

	it("does not overlap matches, and has no next character at a text's end", () => {
		expect(findMatches(texts("aaa"), "aa")).toEqual([
			{ text: 0, start: 0, end: 2, next: "a" },
		]);
		expect(findMatches(texts("ab"), "b")).toEqual([
			{ text: 0, start: 1, end: 2, next: "" },
		]);
	});

	it("finds nothing for an empty pattern", () => {
		expect(findMatches(texts("abc"), "")).toEqual([]);
	});
});

describe("assignLabels", () => {
	it("gives the nearest matches the home row first", () => {
		const labels = assignLabels(
			[candidate("far", "", 30), candidate("near", "", 1)],
			new Map(),
		);
		expect([...labels]).toEqual([
			["near", "a"],
			["far", "s"],
		]);
	});

	it("never uses a letter that follows a match, in either case", () => {
		const labels = assignLabels(
			[candidate("one", "A", 1), candidate("two", "s", 2)],
			new Map(),
		);
		expect([...labels.values()]).toEqual(["d", "f"]);
		const keys = assignLabels(
			Array.from({ length: 60 }, (_, index) =>
				candidate(`${index}`, "a", index),
			),
			new Map(),
		);
		expect([...keys.values()]).not.toContain("a");
		expect([...keys.values()]).not.toContain("shift+a");
	});

	it("keeps a lower-case label from the key before while it is still free", () => {
		const labels = assignLabels(
			[candidate("new", "", 1), candidate("kept", "", 5)],
			new Map([["kept", "a"]]),
		);
		expect(labels.get("kept")).toBe("a");
		expect(labels.get("new")).toBe("s");
		const blocked = assignLabels(
			[candidate("kept", "a", 5)],
			new Map([["kept", "a"]]),
		);
		expect(blocked.get("kept")).toBe("s");
		const capital = assignLabels(
			[candidate("near", "", 1), candidate("far", "", 5)],
			new Map([["near", "shift+k"]]),
		);
		expect(capital.get("near")).toBe("a");
	});

	it("uses capitals after the lower-case letters, and leaves the rest unlabelled", () => {
		const many = Array.from({ length: LABEL_KEYS.length + 3 }, (_, index) =>
			candidate(`${index}`, "", index),
		);
		const labels = assignLabels(many, new Map());
		expect(labels.size).toBe(LABEL_KEYS.length);
		expect(labels.get("26")).toBe("shift+a");
		expect(labels.has(`${LABEL_KEYS.length}`)).toBe(false);
	});
});
