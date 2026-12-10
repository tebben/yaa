import {
	CRASH_LIMIT,
	CRASH_WINDOW_MS,
	recordCrash,
} from "@yaa/contracts/crash-budget";
import { describe, expect, it } from "vitest";

describe("recordCrash", () => {
	it("uses up the budget with the limit's crash inside the window", () => {
		let crashes: number[] = [];
		for (let crash = 1; crash < CRASH_LIMIT; crash++) {
			const result = recordCrash(crashes, crash * 1000);
			expect(result.exhausted).toBe(false);
			crashes = result.crashes;
		}
		expect(recordCrash(crashes, CRASH_LIMIT * 1000).exhausted).toBe(true);
	});

	it("forgets crashes older than the window", () => {
		const old = Array.from({ length: CRASH_LIMIT - 1 }, (_, index) => index);
		const result = recordCrash(old, CRASH_WINDOW_MS + CRASH_LIMIT);
		expect(result).toEqual({
			crashes: [CRASH_WINDOW_MS + CRASH_LIMIT],
			exhausted: false,
		});
	});
});
