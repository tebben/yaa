import { describe, expect, it } from "vitest";
import { parseUsageLog, sessionFileOf } from "../cli.ts";

// Lines shaped as Pi 1.7.0 writes them to a session file.
const usage = (overrides: Record<string, unknown> = {}) => ({
	input: 13,
	output: 46,
	cacheRead: 100,
	cacheWrite: 4222,
	totalTokens: 4381,
	cost: { total: 0.0055 },
	reasoning: 29,
	...overrides,
});
const reply = (
	timestamp: string,
	model = "claude-haiku-4.5",
	overrides: Record<string, unknown> = {},
): string =>
	JSON.stringify({
		type: "message",
		id: "3841d4db",
		parentId: "8232ca8f",
		timestamp,
		message: {
			role: "assistant",
			content: [{ type: "text", text: "Hi" }],
			api: "anthropic-messages",
			provider: "github-copilot",
			model,
			usage: usage(overrides),
			stopReason: "stop",
			timestamp: 1797069105981,
		},
	});
const header = JSON.stringify({
	type: "session",
	version: 3,
	id: "01a269aa",
	timestamp: "2026-12-12T09:51:29.948Z",
	cwd: "/repo",
});
const prompt = JSON.stringify({
	type: "message",
	id: "a1",
	parentId: null,
	timestamp: "2026-12-12T09:51:30.000Z",
	message: { role: "user", content: "Hello", timestamp: 1797069090000 },
});
const at = (iso: string) => Date.parse(iso);

describe("sessionFileOf", () => {
	it("finds the pi session file pi-acp recorded for an ACP session", () => {
		const map = JSON.stringify({
			version: 1,
			sessions: {
				s1: {
					sessionId: "s1",
					cwd: "/repo",
					sessionFile: "/home/me/.pi/agent/sessions/--repo--/s1.jsonl",
					updatedAt: "2026-12-12T09:51:24.946Z",
				},
			},
		});
		expect(sessionFileOf(map, "s1")).toBe(
			"/home/me/.pi/agent/sessions/--repo--/s1.jsonl",
		);
		expect(sessionFileOf(map, "s2")).toBeUndefined();
	});
});

describe("parseUsageLog", () => {
	it("reads each reply's model and tokens as pi counts them", () => {
		const text = [header, prompt, reply("2026-12-12T09:51:47.123Z")].join("\n");
		expect(parseUsageLog(text, 0, Number.MAX_SAFE_INTEGER)).toEqual([
			{
				at: at("2026-12-12T09:51:47.123Z"),
				model: "github-copilot/claude-haiku-4.5",
				tokens: {
					input: 13,
					output: 46,
					total: 4381,
					thought: 29,
					cacheRead: 100,
					cacheWrite: 4222,
				},
			},
		]);
	});

	it("reads usage entries for work outside the conversation", () => {
		const warm = JSON.stringify({
			type: "usage",
			id: "f6",
			parentId: "e5",
			timestamp: "2026-12-12T10:00:00.000Z",
			kind: "cache_warm",
			provider: "anthropic",
			model: "claude-sonnet-5",
			usage: usage({ input: 0, output: 0, reasoning: undefined }),
		});
		const [first] = parseUsageLog(warm, 0, Number.MAX_SAFE_INTEGER);
		expect(first?.model).toBe("anthropic/claude-sonnet-5");
		expect(first?.tokens).toEqual({
			input: 0,
			output: 0,
			total: 4381,
			cacheRead: 100,
			cacheWrite: 4222,
		});
	});

	it("keeps the requests that ended after the start and up to the end, oldest first", () => {
		const text = [
			reply("2026-12-12T10:00:30.000Z", "late"),
			reply("2026-12-12T10:00:10.000Z", "start"),
			reply("2026-12-12T10:00:20.000Z", "in"),
			reply("2026-12-12T10:00:40.000Z", "end"),
			reply("2026-12-12T10:00:50.000Z", "after"),
		].join("\n");
		const models = parseUsageLog(
			text,
			at("2026-12-12T10:00:10.000Z"),
			at("2026-12-12T10:00:40.000Z"),
		).map(({ model }) => model);
		expect(models).toEqual([
			"github-copilot/in",
			"github-copilot/late",
			"github-copilot/end",
		]);
	});

	it("fails on a reply it cannot read", () => {
		expect(() =>
			parseUsageLog(
				reply("2026-12-12T10:00:00.000Z", "m", { input: "many" }),
				0,
				Number.MAX_SAFE_INTEGER,
			),
		).toThrow();
		expect(parseUsageLog(header, 0, Number.MAX_SAFE_INTEGER)).toEqual([]);
	});
});
