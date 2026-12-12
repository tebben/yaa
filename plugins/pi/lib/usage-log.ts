import type { RequestUsage } from "@yaa/plugin-api";
import * as z from "zod";

// Where `pi-acp` keeps the pi session file of each ACP session, as far as the
// provider reads it (pi-acp 0.0.36). A session without a prompt has an entry
// but no file.
export const SESSION_MAP = "~/.pi/pi-acp/session-map.json";

const sessionMap = z.object({
	sessions: z.record(z.string(), z.object({ sessionFile: z.string().min(1) })),
});

// The session file of an ACP session, if `pi-acp` recorded one.
export const sessionFileOf = (
	map: string,
	session: string,
): string | undefined =>
	sessionMap.parse(JSON.parse(map)).sessions[session]?.sessionFile;

const usage = z.object({
	input: z.number(),
	output: z.number(),
	cacheRead: z.number(),
	cacheWrite: z.number(),
	totalTokens: z.number(),
	reasoning: z.number().optional(),
});

// The lines of a pi session file that are one request to a model, as far as
// the provider reads them (Pi 1.7.0, session format 3): an assistant message,
// or a `usage` entry for work outside the conversation, such as warming the
// cache. `timestamp` is when the line was written, after the response.
// `input` holds no cache reads or writes, and `reasoning` is part of
// `output`. Compaction summaries name no model and are left out.
const request = z.union([
	z.object({
		type: z.literal("message"),
		timestamp: z.iso.datetime(),
		message: z.object({
			role: z.literal("assistant"),
			provider: z.string().min(1),
			model: z.string().min(1),
			usage,
		}),
	}),
	z.object({
		type: z.literal("usage"),
		timestamp: z.iso.datetime(),
		provider: z.string().min(1),
		model: z.string().min(1),
		usage,
	}),
]);

const isRequest = (entry: unknown): boolean => {
	if (typeof entry !== "object" || entry === null || !("type" in entry)) {
		return false;
	}
	if (entry.type === "usage") return true;
	return (
		entry.type === "message" &&
		"message" in entry &&
		typeof entry.message === "object" &&
		entry.message !== null &&
		"role" in entry.message &&
		entry.message.role === "assistant"
	);
};

// The requests that ended after `after` and up to `until`, oldest first, each
// with the model as the model picker names it (`provider/model`). A request
// that does not read as above fails the whole read, so that core keeps the
// report ACP gave and not a part of the turn.
export const parseUsageLog = (
	text: string,
	after: number,
	until: number,
): RequestUsage[] =>
	text
		.split("\n")
		.filter((line) => line.trim() !== "")
		.map((line): unknown => JSON.parse(line))
		.filter(isRequest)
		.map((entry) => {
			const read = request.parse(entry);
			const { provider, model, usage } =
				read.type === "message" ? read.message : read;
			return {
				at: Date.parse(read.timestamp),
				model: `${provider}/${model}`,
				tokens: {
					input: usage.input,
					output: usage.output,
					total: usage.totalTokens,
					thought: usage.reasoning,
					cacheRead: usage.cacheRead,
					cacheWrite: usage.cacheWrite,
				},
			};
		})
		.filter(({ at }) => at > after && at <= until)
		.sort((first, second) => first.at - second.at);
