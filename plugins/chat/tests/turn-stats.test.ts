import type { AgentEvent } from "@yaa/contracts/agent-events";
import { describe, expect, it } from "vitest";
import {
	appendEvents,
	EMPTY_TRANSCRIPT,
	formatCost,
	formatTokens,
	modelName,
	statsLine,
} from "../transcript.ts";

describe("modelName", () => {
	it("says an id as a person does", () => {
		expect(modelName("claude-haiku-5-5")).toBe("Haiku 5.5");
		expect(modelName("claude-haiku-4-5-20251001")).toBe("Haiku 4.5");
		expect(modelName("claude-opus-5")).toBe("Opus 5");
		expect(modelName("gpt-6.2-sol")).toBe("gpt-6.2-sol");
	});
});

describe("formatting", () => {
	it("keeps tokens and money short", () => {
		expect(formatTokens(412)).toBe("412");
		expect(formatTokens(20_239)).toBe("20k");
		expect(formatTokens(1_460)).toBe("1.5k");
		expect(formatCost({ amount: 0.00237906, currency: "USD" })).toBe("$0.0024");
		expect(formatCost({ amount: 1.2, currency: "USD" })).toBe("$1.20");
	});
});

const read = (events: AgentEvent[]) => appendEvents(EMPTY_TRANSCRIPT, events);

describe("a turn's stats", () => {
	const turn = (cost: number): AgentEvent[] => [
		{ type: "prompt", text: "hi", attachments: [], at: 1000 },
		{ type: "message", text: "ok", at: 2000 },
		{
			type: "usage",
			used: 10,
			size: 100,
			model: "claude-haiku-5-5",
			cost: { amount: cost, currency: "USD" },
			at: 3000,
		},
		{
			type: "turn.end",
			stopReason: "end_turn",
			tokens: { input: 2, output: 4, total: 20_239 },
			at: 13_000,
		},
	];

	it("puts the model, tokens, time and cost on the last message", () => {
		const [, message] = read(turn(0.0024)).items;
		expect(message?.kind === "message" && message.stats).toMatchObject({
			model: "claude-haiku-5-5",
			took: 12_000,
			cost: { amount: 0.0024 },
		});
		expect(
			message?.kind === "message" && message.stats && statsLine(message.stats),
		).toBe("Haiku 5.5 · 20k tokens · 12s · $0.0024");
	});

	it("takes the cost of one turn from a session's running total", () => {
		const second = turn(0.0054).map((event) =>
			event.type === "prompt" ? { ...event, text: "again" } : event,
		);
		const items = appendEvents(read(turn(0.0024)), second).items;
		const last = items.findLast(({ kind }) => kind === "message");
		const cost = last?.kind === "message" && last.stats?.cost?.amount;
		expect(cost).toBeCloseTo(0.003, 6);
	});

	it("names the picked model when the agent says none", () => {
		const events = turn(0.001).filter(({ type }) => type !== "usage");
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
		const items = read([config, ...events]).items;
		const last = items.findLast(({ kind }) => kind === "message");
		expect(last?.kind === "message" && last.stats?.model).toBe("Auto");
	});
});
