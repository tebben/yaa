import { newer, newestGlibc } from "@yaa/desktop/glibc";
import { describe, expect, it } from "vitest";

describe("newestGlibc", () => {
	it("compares versions by number, not as text", () => {
		expect(
			newestGlibc("(GLIBC_2.4) read\n(GLIBC_2.34) dlopen\n(GLIBC_2.9) pipe2"),
		).toEqual([2, 34]);
		expect(newer([2, 35], [2, 4])).toBe(true);
		expect(newer([2, 35], [2, 35])).toBe(false);
	});

	it("is undefined for a binary that links no glibc", () => {
		expect(newestGlibc("no dynamic symbols")).toBeUndefined();
	});
});
