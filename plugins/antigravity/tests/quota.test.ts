import { describe, expect, it } from "vitest";
import { parseQuota } from "../cli.ts";

// What Antigravity CLI 1.5.29 prints, trimmed.
const printed = (groups: unknown[]) =>
	JSON.stringify({
		conversation_id: "",
		status: "SUCCESS",
		response: "Gemini Models\tWeekly Limit Remaining\t21%\t…",
		command: { name: "usage", data: { description: "…", groups } },
	});

describe("parseQuota", () => {
	it("reads each group's windows and the models it limits", () => {
		const quota = parseQuota(
			printed([
				{
					name: "Gemini Models",
					description:
						"Models within this group: Gemini 4 Neon, Orchestrator (Neon)",
					buckets: [
						{
							id: "gemini-weekly",
							name: "Weekly Limit Remaining",
							window: "weekly",
							remaining_fraction: 0.25,
							reset_time: "2026-12-13T11:07:44Z",
						},
						{
							id: "gemini-5h",
							name: "Five Hour Limit Remaining",
							window: "5h",
							remaining_fraction: 1,
						},
					],
				},
				{
					name: "Claude and GPT models",
					buckets: [
						{
							id: "3p-daily",
							name: "Daily Limit Remaining",
							window: "daily",
							remaining_fraction: -0.1,
						},
					],
				},
			]),
		);
		expect(quota).toEqual({
			windows: [
				{
					name: "Weekly",
					group: "Gemini Models",
					used: 0.75,
					resetsAt: Date.parse("2026-12-13T11:07:44Z"),
					models: ["Gemini 4 Neon", "Orchestrator (Neon)"],
				},
				{
					name: "5-hour",
					group: "Gemini Models",
					used: 0,
					models: ["Gemini 4 Neon", "Orchestrator (Neon)"],
				},
				{
					name: "Daily Limit Remaining",
					group: "Claude and GPT models",
					used: 1,
				},
			],
		});
	});

	it("has no limits without a group", () => {
		expect(parseQuota(printed([]))).toBeNull();
	});

	it("throws what the CLI said when it failed, and for other output", () => {
		expect(() =>
			parseQuota(
				JSON.stringify({ status: "ERROR", response: "Please sign in." }),
			),
		).toThrow("Please sign in.");
		expect(() => parseQuota("Usage: agy …")).toThrow(/did not say/);
	});
});
