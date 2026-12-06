import { describe, expect, it } from "vitest";
import { modelName, parseUsageLog } from "../cli.ts";

// Messages as the CLI stores them, built with the wire format's two shapes.
const varint = (value: number): number[] => {
	const bytes: number[] = [];
	let rest = value;
	while (rest >= 128) {
		bytes.push((rest % 128) + 128);
		rest = Math.floor(rest / 128);
	}
	return [...bytes, rest];
};
const number = (field: number, value: number) => [
	...varint(field * 8),
	...varint(value),
];
const bytes = (field: number, value: readonly number[]) => [
	...varint(field * 8 + 2),
	...varint(value.length),
	...value,
];
const text = (field: number, value: string) =>
	bytes(field, [...new TextEncoder().encode(value)]);

const usage = (id: string, figures: Record<number, number>) => [
	...Object.entries(figures).flatMap(([field, value]) =>
		number(Number(field), value),
	),
	...text(7, id),
];
// A request to a model: its usage and the name of the model.
const generation = (
	model: string,
	id: string,
	figures: Record<number, number>,
) =>
	Uint8Array.from(
		bytes(1, [...bytes(4, usage(id, figures)), ...text(19, model)]),
	);
// The step that ended a response, at a time in seconds and nanoseconds.
const step = (id: string, seconds: number, nanos = 0) =>
	Uint8Array.from([
		...bytes(7, [...number(1, seconds), ...number(2, nanos)]),
		...bytes(9, usage(id, {})),
	]);

const noLimit = Number.MAX_SAFE_INTEGER;
// Input 2, cache reads 5, reasoning 9, output 10.
const figures = { 2: 100, 5: 4000, 9: 30, 10: 20 };

describe("parseUsageLog", () => {
	it("reads a request's model and tokens, with the reasoning inside its output", () => {
		const requests = parseUsageLog(
			{
				steps: [step("a", 1000, 500_000_000)],
				generations: [generation("gemini-4-neon", "a", figures)],
			},
			0,
			noLimit,
		);
		expect(requests).toEqual([
			{
				at: 1_000_500,
				model: "gemini-4-neon",
				tokens: {
					input: 100,
					output: 50,
					total: 4150,
					thought: 30,
					cacheRead: 4000,
				},
			},
		]);
	});

	it("keeps the requests that ended after the start and up to the end, oldest first", () => {
		const conversation = {
			steps: [step("c", 30), step("a", 10), step("b", 20), step("d", 40)],
			generations: ["a", "b", "c", "d"].map((id) =>
				generation(`model-${id}`, id, figures),
			),
		};
		expect(
			parseUsageLog(conversation, 10_000, 40_000).map(({ model }) => model),
		).toEqual(["model-b", "model-c", "model-d"]);
	});

	it("names a model as the model behind it, and leaves out one without a name", () => {
		const conversation = {
			steps: [step("a", 1), step("b", 2), step("c", 3)],
			generations: [
				generation("gemini-pro-orchestrator-neon", "a", figures),
				generation("claude-sonnet-5-5-high", "b", figures),
				generation("", "c", {}),
			],
		};
		expect(
			parseUsageLog(conversation, 0, noLimit).map(({ model }) => model),
		).toEqual(["gemini-4-neon", "claude-sonnet-5-5"]);
		expect(modelName("gemini-flash-worker-agy")).toBe("gemini-4-hydrogen");
		expect(modelName("gemini-4-hydrogen")).toBe("gemini-4-hydrogen");
	});

	it("fails on a request no step ended, and on bytes that are no message", () => {
		expect(() =>
			parseUsageLog(
				{ steps: [], generations: [generation("m", "a", figures)] },
				0,
				noLimit,
			),
		).toThrow("no step");
		expect(() =>
			parseUsageLog(
				{ steps: [Uint8Array.from([0x0a, 0x09, 1])], generations: [] },
				0,
				noLimit,
			),
		).toThrow();
	});
});
