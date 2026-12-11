import type { Quota } from "@yaa/contracts/providers";
import {
	quotaLevel,
	resetText,
	tightestWindow,
	usedPercent,
	windowsFor,
} from "@yaa/contracts/quota-windows";
import { describe, expect, it } from "vitest";

const quota: Quota = {
	windows: [
		{ name: "5-hour", used: 0.38, resetsAt: 1_000 },
		{ name: "Weekly", used: 0.61, resetsAt: 5_000 },
		{ name: "Fable weekly", used: 0.9, resetsAt: 5_000, models: ["Fable"] },
		{
			name: "5-hour",
			group: "Gemini Models",
			used: 0.2,
			models: ["Gemini 4 Neon", "Orchestrator (Neon)"],
		},
	],
};

const names = (model: string | undefined) =>
	windowsFor(quota, model).map(({ name, group }) => group ?? name);

describe("windowsFor", () => {
	it("keeps the windows for every model and those that name the chat's", () => {
		expect(names("Fable 5.2")).toEqual(["5-hour", "Weekly", "Fable weekly"]);
		expect(names("Orchestrator (Neon)")).toEqual([
			"5-hour",
			"Weekly",
			"Gemini Models",
		]);
	});

	it("does not take a name for the start of a longer word", () => {
		expect(names("Fablex 1")).toEqual(["5-hour", "Weekly"]);
	});

	it("leaves out every named window while the model is not known", () => {
		expect(names(undefined)).toEqual(["5-hour", "Weekly"]);
	});
});

describe("tightestWindow", () => {
	it("picks the most used, and of those used alike the one that lasts", () => {
		expect(tightestWindow(windowsFor(quota, "Opus 5.5"))?.name).toBe("Weekly");
		expect(
			tightestWindow([
				{ name: "5-hour", used: 1, resetsAt: 1_000 },
				{ name: "Weekly", used: 1, resetsAt: 5_000 },
			])?.name,
		).toBe("Weekly");
		expect(tightestWindow([])).toBeUndefined();
	});
});

describe("usedPercent", () => {
	it("says 100% only at the limit", () => {
		expect([0, 0.385, 0.999, 1].map(usedPercent)).toEqual([
			"0%",
			"38%",
			"99%",
			"100%",
		]);
	});
});

describe("resetText", () => {
	const now = new Date(2026, 11, 11, 10, 0).getTime();
	const minutes = (count: number) => now + count * 60_000;

	it("counts down within a day", () => {
		expect(resetText(minutes(0.2), now)).toBe("in 1m");
		expect(resetText(minutes(42), now)).toBe("in 42m");
		expect(resetText(minutes(120), now)).toBe("in 2h");
		expect(resetText(minutes(134), now)).toBe("in 2h 14m");
	});

	it("names the day and time after a day", () => {
		expect(resetText(new Date(2026, 11, 14, 9, 0).getTime(), now)).toBe(
			"Mon 09:00",
		);
		expect(
			resetText(new Date(2026, 11, 18, 7, 59, 59, 400).getTime(), now),
		).toBe("Fri 08:00");
	});
});

describe("quotaLevel", () => {
	it("warns from 80% and says when the limit is reached", () => {
		expect([0.79, 0.8, 0.99, 1].map(quotaLevel)).toEqual([
			"normal",
			"warning",
			"warning",
			"reached",
		]);
	});
});
