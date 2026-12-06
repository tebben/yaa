import { describe, expect, it } from "vitest";
import { parseUsageLog } from "../cli.ts";

// Lines shaped as Copilot CLI 1.0.116 writes them to a session's events.jsonl.
const request = (
	timestamp: string,
	usage: Record<string, unknown> = {},
): string =>
	JSON.stringify({
		type: "session.usage_record",
		timestamp,
		data: {
			usage: {
				model: "claude-opus-5.5",
				inputTokens: 115,
				outputTokens: 20,
				cacheReadTokens: 100,
				cacheWriteTokens: 5,
				reasoningTokens: 8,
				initiator: "agent",
				...usage,
			},
		},
	});
const other = JSON.stringify({
	type: "assistant.message",
	timestamp: "2026-12-03T10:00:01.000Z",
	data: { content: "mentions session.usage_record in text" },
});
const at = (iso: string) => Date.parse(iso);

describe("parseUsageLog", () => {
	it("reads each request's model and tokens as the agent counts them", () => {
		const text = [
			other,
			request("2026-12-03T10:00:02.000Z", { model: "gpt-6.1-terra" }),
		].join("\n");
		expect(parseUsageLog(text, 0, Number.MAX_SAFE_INTEGER)).toEqual([
			{
				at: at("2026-12-03T10:00:02.000Z"),
				model: "gpt-6.1-terra",
				tokens: {
					input: 115,
					output: 20,
					total: 135,
					thought: 8,
					cacheRead: 100,
					cacheWrite: 5,
				},
			},
		]);
	});

	it("keeps the requests that ended after the start and up to the end, oldest first", () => {
		const text = [
			request("2026-12-03T10:00:30.000Z", { model: "late" }),
			request("2026-12-03T10:00:10.000Z", { model: "start" }),
			request("2026-12-03T10:00:20.000Z", { model: "in" }),
			request("2026-12-03T10:00:40.000Z", { model: "end" }),
			request("2026-12-03T10:00:50.000Z", { model: "after" }),
		].join("\n");
		const models = parseUsageLog(
			text,
			at("2026-12-03T10:00:10.000Z"),
			at("2026-12-03T10:00:40.000Z"),
		).map(({ model }) => model);
		expect(models).toEqual(["in", "late", "end"]);
	});

	it("takes a request without cache or reasoning as reporting none", () => {
		const text = request("2026-12-03T10:00:02.000Z", {
			cacheReadTokens: undefined,
			cacheWriteTokens: undefined,
			reasoningTokens: undefined,
		});
		const [first] = parseUsageLog(text, 0, Number.MAX_SAFE_INTEGER);
		expect(first?.tokens).toEqual({ input: 115, output: 20, total: 135 });
	});

	it("fails on a usage record it cannot read, and on a text without any", () => {
		expect(() =>
			parseUsageLog(
				request("2026-12-03T10:00:02.000Z", { inputTokens: "many" }),
				0,
				1,
			),
		).toThrow();
		expect(parseUsageLog(other, 0, Number.MAX_SAFE_INTEGER)).toEqual([]);
	});
});
