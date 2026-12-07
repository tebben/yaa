import { paused, remaining, resumed, started } from "@yaa/web/countdown";
import { describe, expect, it } from "vitest";

describe("countdown", () => {
	it("runs down from when it starts, and stops at nothing left", () => {
		const countdown = started(10_000, 1_000, false);
		expect(remaining(countdown, 4_000)).toBe(7_000);
		expect(remaining(countdown, 20_000)).toBe(0);
	});

	it("keeps what was left while paused, and goes on from there", () => {
		const held = paused(started(10_000, 0, false), 3_000);
		expect(remaining(held, 60_000)).toBe(7_000);
		const going = resumed(held, 60_000);
		expect(remaining(going, 62_000)).toBe(5_000);
	});

	it("waits for the release when started while held", () => {
		const countdown = started(10_000, 0, true);
		expect(remaining(countdown, 50_000)).toBe(10_000);
		expect(remaining(resumed(countdown, 50_000), 51_000)).toBe(9_000);
	});

	it("ignores pausing a paused one and resuming a running one", () => {
		const running = started(10_000, 0, false);
		expect(resumed(running, 5_000)).toBe(running);
		const held = paused(running, 2_000);
		expect(paused(held, 9_000)).toBe(held);
	});
});
