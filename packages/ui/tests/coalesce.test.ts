import { describe, expect, it } from "vitest";
import { coalesce } from "../index.ts";

describe("coalesce", () => {
	it("runs once more after the running read, however often it was asked", async () => {
		const gates: (() => void)[] = [];
		let runs = 0;
		const read = coalesce(
			() =>
				new Promise<void>((resolve) => {
					runs++;
					gates.push(resolve);
				}),
			() => undefined,
		);
		const first = read();
		void read();
		void read();
		expect(runs).toBe(1);
		gates.shift()?.();
		await Promise.resolve();
		await Promise.resolve();
		expect(runs).toBe(2);
		gates.shift()?.();
		await first;
		expect(runs).toBe(2);
	});

	it("hands a failure to fail and runs again when asked", async () => {
		const failures: unknown[] = [];
		let runs = 0;
		const read = coalesce(
			async () => {
				runs++;
				throw new Error("gone");
			},
			(reason) => failures.push(reason),
		);
		await read();
		await read();
		expect(runs).toBe(2);
		expect(failures).toHaveLength(2);
	});
});
