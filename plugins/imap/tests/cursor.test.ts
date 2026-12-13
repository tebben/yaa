import { describe, expect, it } from "vitest";
import { formatCursor, lastUid, nextUids } from "../cursor.ts";

describe("lastUid", () => {
	it("reads the cursor of the same mailbox", () => {
		expect(lastUid(formatCursor(7n, 42), 7n)).toBe(42);
	});
	it("starts again when the mailbox was renumbered", () => {
		expect(lastUid(formatCursor(7n, 42), 8n)).toBe(0);
		expect(lastUid(null, 8n)).toBe(0);
	});
});

describe("nextUids", () => {
	it("gives the lowest new UIDs first, without the one a range repeats", () => {
		expect(nextUids([12, 10, 11, 9], 9, 2)).toEqual({
			uids: [10, 11],
			more: true,
		});
		expect(nextUids([9], 9, 25)).toEqual({ uids: [], more: false });
	});
});
