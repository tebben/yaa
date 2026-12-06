import type { AgentEvent } from "@yaa/contracts/agent-events";
import { describe, expect, it } from "vitest";
import { workUsage } from "../usage.ts";

// Without a cache in the input count.
const plain = { inputHoldsCache: false, cumulative: false };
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
		expect(workUsage(events, 10_000, plain)?.agentTime).toBe(4000);
	});

	it("counts a wait still open until the work's end", () => {
		const events: AgentEvent[] = [
			prompt,
			request("a", 3000),
			{ type: "interrupted" },
		];
		expect(workUsage(events, 9000, plain)?.agentTime).toBe(2000);
	});

	// The shapes agents report, from real turns: Claude Code's input leaves the
	// cache out and has no reasoning; Copilot CLI's holds the cache and its
	// reasoning is inside its output (docs/decisions/0104-token-buckets.md).
	it("splits tokens into the five buckets as each provider reports them", () => {
		const tokens = (
			reported: Parameters<typeof end>[0],
			inputHoldsCache: boolean,
		) =>
			workUsage([prompt, end(reported)], 2000, {
				inputHoldsCache,
				cumulative: false,
			})?.tokens;
		expect(
			tokens(
				{ input: 10, output: 20, total: 135, cacheRead: 100, cacheWrite: 5 },
				false,
			),
		).toEqual({
			input: 10,
			output: 20,
			reasoning: null,
			cacheRead: 100,
			cacheWrite: 5,
		});
		expect(
			tokens(
				{
					input: 115,
					output: 20,
					total: 135,
					thought: 8,
					cacheRead: 100,
					cacheWrite: 5,
				},
				true,
			),
		).toEqual({
			input: 10,
			output: 12,
			reasoning: 8,
			cacheRead: 100,
			cacheWrite: 5,
		});
	});

	it("counts no tokens for a report short of its own parts", () => {
		const report = { input: 50, output: 20, total: 70, cacheRead: 100 };
		expect(
			workUsage([prompt, end(report)], 2000, {
				inputHoldsCache: true,
				cumulative: false,
			}),
		).toMatchObject({ tokens: undefined, agentTime: 1000 });
		expect(
			workUsage([prompt, end({ ...report, thought: 30 })], 2000, plain)?.tokens,
		).toBeUndefined();
	});

	// Copilot CLI reports the session so far at every turn's end, from real
	// turns (docs/decisions/0106-cumulative-token-report.md).
	describe("for an agent that reports the session so far", () => {
		const session = { inputHoldsCache: true, cumulative: true };
		const first = {
			input: 115,
			output: 20,
			total: 135,
			thought: 8,
			cacheRead: 100,
			cacheWrite: 5,
		};
		const second = {
			input: 330,
			output: 50,
			total: 380,
			thought: 20,
			cacheRead: 300,
			cacheWrite: 10,
		};
		const turn = (reported: Parameters<typeof end>[0]): AgentEvent[] => [
			{ ...prompt, at: 3000 },
			end(reported, 4000),
		];

		it("counts a turn's own tokens, the first turn's all of them", () => {
			const events = [prompt, end(first)];
			expect(workUsage(events, 2000, session)?.tokens).toEqual({
				input: 10,
				output: 12,
				reasoning: 8,
				cacheRead: 100,
				cacheWrite: 5,
			});
			expect(
				workUsage([...events, ...turn(second)], 4000, session)?.tokens,
			).toEqual({
				input: 10,
				output: 18,
				reasoning: 12,
				cacheRead: 200,
				cacheWrite: 5,
			});
		});

		it("counts a turn that used nothing as none", () => {
			const events = [prompt, end(first), ...turn(first)];
			expect(workUsage(events, 4000, session)?.tokens).toEqual({
				input: 0,
				output: 0,
				reasoning: 0,
				cacheRead: 0,
				cacheWrite: 0,
			});
		});

		it("counts no tokens for a turn whose counter restarted, and the next from it", () => {
			const restarted = {
				input: 40,
				output: 6,
				total: 46,
				cacheRead: 30,
				cacheWrite: 2,
			};
			const next = {
				input: 90,
				output: 16,
				total: 106,
				cacheRead: 70,
				cacheWrite: 6,
			};
			const events = [prompt, end(first), ...turn(restarted)];
			expect(workUsage(events, 4000, session)?.tokens).toBeUndefined();
			expect(
				workUsage(
					[...events, { ...prompt, at: 5000 }, end(next, 6000)],
					6000,
					session,
				)?.tokens,
			).toMatchObject({ cacheRead: 40, cacheWrite: 4 });
		});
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
		expect(workUsage([config, prompt, end()], 2000, plain)?.model).toBe("Auto");
		expect(workUsage([config, prompt, said, end()], 2000, plain)?.model).toBe(
			"claude-opus-5",
		);
	});

	it("takes each turn once, and nothing outside one", () => {
		const failed: AgentEvent = { type: "error", message: "gone" };
		expect(workUsage([prompt, failed], 2000, plain)).toMatchObject({
			agentTime: 1000,
			tokens: undefined,
		});
		expect(workUsage([prompt, failed, failed], 2000, plain)).toBeUndefined();
		expect(
			workUsage([{ type: "resuming" }, failed], 2000, plain),
		).toBeUndefined();
		expect(workUsage([prompt], 2000, plain)).toBeUndefined();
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
		expect(workUsage(events, 63_000, plain)).toMatchObject({
			agentTime: 4000,
			tokens: undefined,
		});
	});

	it("counts what goes on after a turn, until the next prompt", () => {
		const next = { ...prompt, at: 9000 };
		expect(workUsage([...turn, next], 9000, plain)?.agentTime).toBe(7000);
		expect(
			workUsage([...turn, next, end(undefined, 9500)], 9500, plain)?.agentTime,
		).toBe(500);
	});

	it("passes over the moment an agent takes to settle after a turn", () => {
		expect(
			workUsage([...turn, working(false, 2002)], 2002, plain),
		).toBeUndefined();
	});
});
