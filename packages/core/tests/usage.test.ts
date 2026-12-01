import type { AgentEvent } from "@yaa/contracts/agent-events";
import { describe, expect, it } from "vitest";
import { turnUsage } from "../usage.ts";

const prompt: AgentEvent = {
	type: "prompt",
	text: "go",
	attachments: [],
	at: 1000,
};
const end = (
	tokens?: Extract<AgentEvent, { type: "turn.end" }>["tokens"],
): AgentEvent => ({ type: "turn.end", stopReason: "end_turn", tokens });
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

describe("turnUsage", () => {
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
		expect(turnUsage(events, 10_000)?.agentTime).toBe(4000);
	});

	it("counts a wait still open until the turn's end", () => {
		const events: AgentEvent[] = [
			prompt,
			request("a", 3000),
			{ type: "interrupted" },
		];
		expect(turnUsage(events, 9000)?.agentTime).toBe(2000);
	});

	it("counts reasoning only where the total holds it apart from the output", () => {
		const tokens = { input: 10, output: 20, thought: 5, cacheRead: 100 };
		const reasoning = (total: number) =>
			turnUsage([prompt, end({ ...tokens, total })], 2000)?.tokens;
		expect(reasoning(135)).toEqual({
			input: 10,
			output: 20,
			cached: 100,
			reasoning: 5,
		});
		expect(reasoning(130)?.reasoning).toBe(0);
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
		expect(turnUsage([config, prompt, end()], 2000)?.model).toBe("Auto");
		expect(turnUsage([config, prompt, said, end()], 2000)?.model).toBe(
			"claude-opus-5",
		);
	});

	it("takes each turn once, and nothing outside a turn", () => {
		const failed: AgentEvent = { type: "error", message: "gone" };
		expect(turnUsage([prompt, failed], 2000)).toMatchObject({
			agentTime: 1000,
			tokens: undefined,
		});
		expect(turnUsage([prompt, failed, failed], 2000)).toBeUndefined();
		expect(turnUsage([{ type: "resuming" }, failed], 2000)).toBeUndefined();
		expect(turnUsage([prompt], 2000)).toBeUndefined();
	});
});
