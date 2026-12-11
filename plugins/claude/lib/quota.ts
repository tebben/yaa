import type { Quota, QuotaWindow } from "@yaa/plugin-api";
import * as z from "zod";

const REQUEST_ID = "yaa-quota";

// The arguments that start Claude Code to answer one request on stdin and
// end, touching no session and running no hooks.
export const QUOTA_ARGS = [
	"--output-format",
	"stream-json",
	"--input-format",
	"stream-json",
	"--verbose",
	"--no-session-persistence",
	"--settings",
	JSON.stringify({ disableAllHooks: true }),
];

// Asks for the subscription's limits. The request is not in Claude Code's
// documented SDK protocol, so what it answers is read with care.
export const QUOTA_REQUEST = `${JSON.stringify({
	type: "control_request",
	request_id: REQUEST_ID,
	request: { subtype: "get_usage", skip_behaviors: true },
})}\n`;

// A window as Claude Code 2.1.341 reports it: `utilization` is a percentage.
const window = z.object({
	utilization: z.number(),
	resets_at: z.string().nullish(),
});

const usage = z.object({
	subscription_type: z.string().nullish(),
	rate_limits_available: z.boolean().nullish(),
	rate_limits: z
		.object({
			five_hour: window.nullish(),
			seven_day: window.nullish(),
			model_scoped: z
				.array(window.extend({ display_name: z.string().min(1) }))
				.nullish(),
			extra_usage: z
				.object({
					is_enabled: z.boolean(),
					utilization: z.number().nullish(),
				})
				.nullish(),
		})
		.nullish(),
});

const response = z.object({
	type: z.literal("control_response"),
	response: z.discriminatedUnion("subtype", [
		z.object({
			subtype: z.literal("success"),
			request_id: z.literal(REQUEST_ID),
			response: usage,
		}),
		z.object({
			subtype: z.literal("error"),
			request_id: z.literal(REQUEST_ID),
			error: z.string(),
		}),
	]),
});

const readJson = (line: string): unknown => {
	try {
		return JSON.parse(line);
	} catch {
		return undefined;
	}
};

const fraction = (percent: number) => Math.min(Math.max(percent / 100, 0), 1);

const windowOf = (
	name: string,
	{ utilization, resets_at }: z.infer<typeof window>,
	models?: string[],
): QuotaWindow => {
	const resetsAt = resets_at == null ? Number.NaN : Date.parse(resets_at);
	return {
		name,
		used: fraction(utilization),
		...(Number.isNaN(resetsAt) ? {} : { resetsAt }),
		...(models === undefined ? {} : { models }),
	};
};

// What Claude Code answered to `QUOTA_REQUEST`: the limits, or null when it
// is not on a subscription. Throws when it answered nothing that says.
export const parseQuota = (stdout: string): Quota | null => {
	const answer = stdout
		.split("\n")
		.map((line) => response.safeParse(readJson(line)))
		.find(({ success }) => success)?.data?.response;
	if (answer === undefined) {
		throw new Error("Claude Code did not say how much of its limits is used");
	}
	if (answer.subtype === "error") throw new Error(answer.error);
	const read = answer.response;
	const limits = read.rate_limits;
	if (
		read.subscription_type == null ||
		read.rate_limits_available !== true ||
		limits == null
	) {
		return null;
	}
	const windows = [
		...(limits.five_hour == null ? [] : [windowOf("5-hour", limits.five_hour)]),
		...(limits.seven_day == null ? [] : [windowOf("Weekly", limits.seven_day)]),
		...(limits.model_scoped ?? []).map((scoped) =>
			windowOf(`${scoped.display_name} weekly`, scoped, [scoped.display_name]),
		),
	];
	const extra = limits.extra_usage;
	const plan = read.subscription_type;
	return {
		plan: `${plan.charAt(0).toUpperCase()}${plan.slice(1)}`,
		windows,
		...(extra?.is_enabled === true && extra.utilization != null
			? { extra: fraction(extra.utilization) }
			: {}),
	};
};
