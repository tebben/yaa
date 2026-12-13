import { createUpdates } from "@yaa/core/updates";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const HOUR = 60 * 60 * 1000;

describe("createUpdates", () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});
	afterEach(() => {
		vi.useRealTimers();
	});

	it("checks after the start and then every four hours", () => {
		const check = vi.fn();
		const updates = createUpdates({
			automatic: () => true,
			check,
			install: vi.fn(),
		});
		updates.report({ kind: "idle" });
		expect(check).not.toHaveBeenCalled();
		vi.advanceTimersByTime(10_000);
		expect(check).toHaveBeenCalledTimes(1);
		updates.report({ kind: "current" });
		vi.advanceTimersByTime(4 * HOUR);
		expect(check).toHaveBeenCalledTimes(2);
	});

	it("checks only when asked while automatic checks are off", () => {
		const check = vi.fn();
		const updates = createUpdates({
			automatic: () => false,
			check,
			install: vi.fn(),
		});
		updates.report({ kind: "idle" });
		vi.advanceTimersByTime(8 * HOUR);
		expect(check).not.toHaveBeenCalled();
		updates.check();
		expect(check).toHaveBeenCalledTimes(1);
	});

	it("does not check in a build that cannot update", () => {
		const check = vi.fn();
		const updates = createUpdates({
			automatic: () => true,
			check,
			install: vi.fn(),
		});
		vi.advanceTimersByTime(8 * HOUR);
		expect(check).not.toHaveBeenCalled();
		expect(() => updates.check()).toThrow("does not update itself");
	});

	it("leaves a check under way and a downloaded release alone", () => {
		const check = vi.fn();
		const updates = createUpdates({
			automatic: () => true,
			check,
			install: vi.fn(),
		});
		updates.report({ kind: "downloading", version: "1.0.0", percent: 5 });
		updates.check();
		updates.report({ kind: "ready", version: "1.0.0" });
		vi.advanceTimersByTime(8 * HOUR);
		expect(check).not.toHaveBeenCalled();
	});

	it("installs only a downloaded release", () => {
		const install = vi.fn();
		const updates = createUpdates({
			automatic: () => true,
			check: vi.fn(),
			install,
		});
		updates.report({ kind: "current" });
		expect(() => updates.install()).toThrow("No update is ready");
		updates.report({ kind: "ready", version: "1.0.0" });
		updates.install();
		expect(install).toHaveBeenCalledTimes(1);
	});

	it("opens a release to download by hand, and looks for a newer one", () => {
		const check = vi.fn();
		const install = vi.fn();
		const updates = createUpdates({ automatic: () => true, check, install });
		updates.report({ kind: "available", version: "1.0.0" });
		updates.install();
		expect(install).toHaveBeenCalledTimes(1);
		vi.advanceTimersByTime(5 * HOUR);
		expect(check).toHaveBeenCalled();
	});
});
