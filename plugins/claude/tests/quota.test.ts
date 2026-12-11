import { describe, expect, it } from "vitest";
import { parseQuota, QUOTA_REQUEST } from "../cli.ts";

// The id the provider's request goes with, which the answer repeats.
const requestId = "yaa-quota";

it("asks with the id it reads the answer by", () => {
	expect(JSON.parse(QUOTA_REQUEST)).toMatchObject({
		request_id: requestId,
		request: { subtype: "get_usage" },
	});
});

// What Claude Code 2.1.341 prints, trimmed to what the provider reads and a
// little it does not.
const printed = (response: unknown) =>
	[
		JSON.stringify({ type: "system", subtype: "init" }),
		JSON.stringify({
			type: "control_response",
			response: { subtype: "success", request_id: requestId, response },
		}),
	].join("\n");

const window = (utilization: number, resets_at: string | null) => ({
	utilization,
	utilization_precise: utilization,
	resets_at,
	locked_reason: null,
});

describe("parseQuota", () => {
	it("reads the 5-hour, weekly and model windows and the extra usage", () => {
		const quota = parseQuota(
			printed({
				subscription_type: "max",
				rate_limits_available: true,
				rate_limits: {
					five_hour: window(5, "2026-12-11T13:30:00.407514+00:00"),
					seven_day: window(61, "2026-12-18T07:00:00+00:00"),
					seven_day_opus: null,
					extra_usage: { is_enabled: true, utilization: 8.5 },
					model_scoped: [{ display_name: "Fable", ...window(120, null) }],
				},
			}),
		);
		expect(quota).toEqual({
			plan: "Max",
			windows: [
				{
					name: "5-hour",
					used: 0.05,
					resetsAt: Date.parse("2026-12-11T13:30:00.407Z"),
				},
				{
					name: "Weekly",
					used: 0.61,
					resetsAt: Date.parse("2026-12-18T07:00:00Z"),
				},
				{ name: "Fable weekly", used: 1, models: ["Fable"] },
			],
			extra: 0.085,
		});
	});

	it("says there is no subscription for an API key", () => {
		expect(
			parseQuota(
				printed({
					subscription_type: null,
					rate_limits_available: false,
					rate_limits: null,
				}),
			),
		).toBeNull();
	});

	it("throws when Claude Code answers no limits or an error", () => {
		expect(() => parseQuota("not json\n")).toThrow(/did not say/);
		expect(() =>
			parseQuota(
				JSON.stringify({
					type: "control_response",
					response: {
						subtype: "error",
						request_id: requestId,
						error: "Unknown subtype",
					},
				}),
			),
		).toThrow("Unknown subtype");
	});
});
