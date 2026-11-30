import { parseConflicts } from "@yaa/contracts/conflicts";
import { describe, expect, it } from "vitest";
import { blockAt, takeLines } from "../merge.ts";

const lines = [
	"<<<<<<< HEAD",
	"mine",
	"=======",
	"theirs",
	">>>>>>> feat",
	"between",
	"<<<<<<< HEAD",
	"=======",
	">>>>>>> feat",
];
const blocks = parseConflicts(lines);

describe("settling a conflict", () => {
	it("writes the sides taken in place of the markers", () => {
		const [first] = blocks;
		if (first === undefined) throw new Error("no conflict");
		expect(takeLines(lines, first, "current")).toEqual(["mine"]);
		expect(takeLines(lines, first, "both")).toEqual(["mine", "theirs"]);
		expect(takeLines(lines, first, "bothIncomingFirst")).toEqual([
			"theirs",
			"mine",
		]);
	});

	it("acts on the conflict at the cursor, or the next one", () => {
		expect(blockAt(blocks, 3)).toBe(0);
		expect(blockAt(blocks, 6)).toBe(1);
		expect(blockAt(blocks, 99)).toBe(1);
	});
});
