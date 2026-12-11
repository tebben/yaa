import type { Quota, QuotaWindow } from "@yaa/plugin-api";
import * as z from "zod";

// What `agy usage --json` prints, as far as the provider reads it
// (Antigravity CLI 1.5.29).
const printed = z.object({
	status: z.string(),
	response: z.string().optional(),
	command: z
		.object({
			data: z.object({
				groups: z.array(
					z.object({
						name: z.string().min(1),
						description: z.string().optional(),
						buckets: z.array(
							z.object({
								name: z.string().min(1),
								window: z.string(),
								remaining_fraction: z.number(),
								reset_time: z.string().optional(),
							}),
						),
					}),
				),
			}),
		})
		.optional(),
});

const WINDOW_NAMES: Partial<Record<string, string>> = {
	"5h": "5-hour",
	weekly: "Weekly",
};

// A group's description lists its models after this, by the labels the
// agent gives them among its model choices.
const MODELS = /^Models within this group:\s*(.+)$/;

const modelsOf = (description: string | undefined) =>
	MODELS.exec(description ?? "")?.[1]
		?.split(",")
		.map((name) => name.trim())
		.filter((name) => name !== "");

const readJson = (text: string): unknown => {
	try {
		return JSON.parse(text);
	} catch {
		return undefined;
	}
};

// The limits `agy usage --json` printed, per group of models; null when it
// names no group. Throws when it says it failed or prints something else.
export const parseQuota = (stdout: string): Quota | null => {
	const read = printed.safeParse(readJson(stdout));
	if (!read.success) {
		throw new Error(
			"Antigravity CLI did not say how much of its limits is used",
		);
	}
	const { status, response, command } = read.data;
	if (status !== "SUCCESS") {
		throw new Error(response?.trim() || `Antigravity CLI said ${status}`);
	}
	const groups = command?.data.groups ?? [];
	if (groups.length === 0) return null;
	return {
		windows: groups.flatMap(({ name: group, description, buckets }) => {
			const models = modelsOf(description);
			return buckets.map((bucket): QuotaWindow => {
				const resetsAt =
					bucket.reset_time === undefined
						? Number.NaN
						: Date.parse(bucket.reset_time);
				return {
					name: WINDOW_NAMES[bucket.window] ?? bucket.name,
					group,
					used: Math.min(Math.max(1 - bucket.remaining_fraction, 0), 1),
					...(Number.isNaN(resetsAt) ? {} : { resetsAt }),
					...(models === undefined || models.length === 0 ? {} : { models }),
				};
			});
		}),
	};
};
