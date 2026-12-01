import type { AgentEvent } from "@yaa/contracts/agent-events";
import { describe, expect, it } from "vitest";
import { workUsage } from "../usage.ts";

const prompt: AgentEvent = {
	type: "prompt",
	text: "go",
	attachments: [],
	at: 1000,
};
const end = (
	tokens?: Extract<AgentEvent, { type: "turn.end" }>["tokens"],
	at = 2000,
): AgentEvent => ({ type: "turn.end", stopReason: "end_turn", tokens, at });
const request = (requestId: string, at: number): AgentEvent => ({
	type: "permission",
	requestId,
	toolCallId: "t",
	options: [],
	at,
});
const resolved = (requestId: string, at: number): AgentEvent => ({
	type: "permission.resolved",
	requestId,
	optionId: null,
	at,
});
const working = (value: boolean, at: number): AgentEvent => ({
	type: "agent.working",
	working: value,
	at,
});

describe("workUsage of a turn", () => {
	it("leaves out the time requests and questions waited, overlapping ones once", () => {
		const events: AgentEvent[] = [
			prompt,
			request("a", 2000),
			{ type: "question", requestId: "b", message: "?", fields: [], at: 3000 },
			resolved("a", 4000),
			{ type: "question.resolved", requestId: "b", action: "accept", at: 7000 },
			// Sent into the turn, so it starts none.
			{ ...prompt, steered: true, at: 8000 },
			end(),
		];
		expect(workUsage(events, 10_000)?.agentTime).toBe(4000);
	});

	it("counts a wait still open until the work's end", () => {
		const events: AgentEvent[] = [
			prompt,
			request("a", 3000),
			{ type: "interrupted" },
		];
		expect(workUsage(events, 9000)?.agentTime).toBe(2000);
	});

	// The shapes agents report: cache reads beside the input, as Claude Code
	// and Antigravity do, or inside it, as Copilot CLI does.
	it("splits tokens into input, cache reads and output, however they are reported", () => {
		const tokens = (reported: Parameters<typeof end>[0]) =>
			workUsage([prompt, end(reported)], 2000)?.tokens;
		expect(
			tokens({
				input: 10,
				output: 20,
				total: 135,
				cacheRead: 100,
				cacheWrite: 5,
			}),
		).toEqual({ input: 15, cached: 100, output: 20 });
		expect(
			tokens({
				input: 115,
				output: 20,
				total: 135,
				thought: 8,
				cacheRead: 100,
				cacheWrite: 5,
			}),
		).toEqual({ input: 15, cached: 100, output: 20 });
	});

	it("names the model the agent says, else the one picked", () => {
		const config: AgentEvent = {
			type: "config",
			options: [
				{
					id: "model",
					name: "Model",
					category: "model",
					value: "a",
					choices: [{ value: "a", label: "Auto" }],
				},
			],
		};
		const said: AgentEvent = {
			type: "usage",
			used: 1,
			size: 2,
			model: "claude-opus-5",
		};
		expect(workUsage([config, prompt, end()], 2000)?.model).toBe("Auto");
		expect(workUsage([config, prompt, said, end()], 2000)?.model).toBe(
			"claude-opus-5",
		);
	});

	it("takes each turn once, and nothing outside one", () => {
		const failed: AgentEvent = { type: "error", message: "gone" };
		expect(workUsage([prompt, failed], 2000)).toMatchObject({
			agentTime: 1000,
			tokens: undefined,
		});
		expect(workUsage([prompt, failed, failed], 2000)).toBeUndefined();
		expect(workUsage([{ type: "resuming" }, failed], 2000)).toBeUndefined();
		expect(workUsage([prompt], 2000)).toBeUndefined();
	});
});

describe("workUsage of an agent's own work", () => {
	const turn = [prompt, working(true, 1001), end()];

	it("counts it from when the agent starts, less its waits, without tokens", () => {
		const events = [
			...turn,
			working(false, 2002),
			working(true, 10_000),
			request("a", 11_000),
			resolved("a", 60_000),
			working(false, 63_000),
		];
		expect(workUsage(events, 63_000)).toMatchObject({
			agentTime: 4000,
			tokens: undefined,
		});
	});

	it("counts what goes on after a turn, until the next prompt", () => {
		const next = { ...prompt, at: 9000 };
		expect(workUsage([...turn, next], 9000)?.agentTime).toBe(7000);
		expect(
			workUsage([...turn, next, end(undefined, 9500)], 9500)?.agentTime,
		).toBe(500);
	});

	it("passes over the moment an agent takes to settle after a turn", () => {
		expect(workUsage([...turn, working(false, 2002)], 2002)).toBeUndefined();
	});
});
