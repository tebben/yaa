import { describe, expect, it, vi } from "vitest";
import { coalesce } from "../index.ts";

describe("coalesce", () => {
	it("runs once more after the running read however often it was asked", async () => {
		const releases: (() => void)[] = [];
		const task = vi.fn(
			() =>
				new Promise<void>((resolve) => {
					releases.push(resolve);
				}),
		);
		const read = coalesce(task, vi.fn());
		const first = read();
		read();
		read();
		expect(task).toHaveBeenCalledTimes(1);
		releases.shift()?.();
		await vi.waitFor(() => expect(task).toHaveBeenCalledTimes(2));
		releases.shift()?.();
		await first;
		expect(task).toHaveBeenCalledTimes(2);
	});

	it("reports a failed read and reads again when asked", async () => {
		const fail = vi.fn();
		const task = vi
			.fn<() => Promise<void>>()
			.mockRejectedValueOnce(new Error("gone"))
			.mockResolvedValueOnce(undefined);
		const read = coalesce(task, fail);
		await read();
		expect(fail).toHaveBeenCalledWith(new Error("gone"));
		await read();
		expect(task).toHaveBeenCalledTimes(2);
	});
});
