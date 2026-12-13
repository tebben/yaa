import { describe, expect, it } from "vitest";
import { renameOver } from "../settings.ts";

const busy = () => Object.assign(new Error("busy"), { code: "EPERM" });

describe("renameOver", () => {
	it("tries again on Windows while the target is busy", () => {
		let calls = 0;
		renameOver(
			"a",
			"b",
			() => {
				calls += 1;
				if (calls < 3) throw busy();
			},
			"win32",
		);
		expect(calls).toBe(3);
	});

	it("gives up after a second, and at once elsewhere or on other errors", () => {
		let calls = 0;
		const failing = () => {
			calls += 1;
			throw busy();
		};
		expect(() => renameOver("a", "b", failing, "win32")).toThrow("busy");
		expect(calls).toBe(20);
		calls = 0;
		expect(() => renameOver("a", "b", failing, "linux")).toThrow("busy");
		expect(calls).toBe(1);
		expect(() =>
			renameOver(
				"a",
				"b",
				() => {
					throw Object.assign(new Error("gone"), { code: "ENOENT" });
				},
				"win32",
			),
		).toThrow("gone");
	});
});
