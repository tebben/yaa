import type { RequestUsage } from "@yaa/plugin-api";
import * as z from "zod";

// The `session.usage_record` lines of a session's `events.jsonl` in the CLI's
// state folder, as far as the provider reads them (Copilot CLI 1.0.116).
// Each is one request to a model, written when it ends, and before the
// `assistant.turn_end` that closes the turn. `inputTokens` holds the cache
// reads and writes (`tokenReport.inputHoldsCache`), and `reasoningTokens` is
// part of `outputTokens`. `model` is the model that served the request:
// `Auto` has been resolved to a concrete one, and a subagent's request names
// its own.
const record = z.object({
	type: z.literal("session.usage_record"),
	timestamp: z.iso.datetime(),
	data: z.object({
		usage: z.object({
			model: z.string().min(1),
			inputTokens: z.number(),
			outputTokens: z.number(),
			cacheReadTokens: z.number().optional(),
			cacheWriteTokens: z.number().optional(),
			reasoningTokens: z.number().optional(),
		}),
	}),
});

// The requests that ended after `after` and up to `until`, oldest first. A
// usage record that does not read as above fails the whole read, so that core
// keeps the report ACP gave and not a part of the turn.
export const parseUsageLog = (
	text: string,
	after: number,
	until: number,
): RequestUsage[] =>
	text
		.split("\n")
		// Most lines are other events, some large: only these are parsed.
		.filter((line) => line.includes("session.usage_record"))
		.map((line): unknown => JSON.parse(line))
		.filter(
			(event) =>
				typeof event === "object" &&
				event !== null &&
				"type" in event &&
				event.type === "session.usage_record",
		)
		.map((event) => {
			const { timestamp, data } = record.parse(event);
			const { usage } = data;
			return {
				at: Date.parse(timestamp),
				model: usage.model,
				tokens: {
					input: usage.inputTokens,
					output: usage.outputTokens,
					total: usage.inputTokens + usage.outputTokens,
					thought: usage.reasoningTokens,
					cacheRead: usage.cacheReadTokens,
					cacheWrite: usage.cacheWriteTokens,
				},
			};
		})
		.filter(({ at }) => at > after && at <= until)
		.sort((first, second) => first.at - second.at);
