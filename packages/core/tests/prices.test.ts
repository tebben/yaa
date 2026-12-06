import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createLogger } from "@yaa/contracts/log";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
	costOf,
	createPriceSource,
	modelKey,
	parsePriceTable,
	priceOf,
} from "../usage.ts";

// The shape of LiteLLM's list, from its file of 2026-12-06.
const list = {
	sample_spec: { input_cost_per_token: 0, output_cost_per_token: 0 },
	"claude-opus-4-5": {
		input_cost_per_token: 5e-6,
		output_cost_per_token: 2.5e-5,
		cache_read_input_token_cost: 5e-7,
		cache_creation_input_token_cost: 6.25e-6,
	},
	"claude-opus-4-5-20251101": {
		input_cost_per_token: 5e-6,
		output_cost_per_token: 2.5e-5,
	},
	"vertex_ai/claude-opus-4-5@20251101": {
		input_cost_per_token: 9,
		output_cost_per_token: 9,
	},
	"azure/gpt-5": { input_cost_per_token: 7, output_cost_per_token: 7 },
	"gpt-5": {
		input_cost_per_token: 1.25e-6,
		output_cost_per_token: 1e-5,
		cache_read_input_token_cost: 1.25e-7,
	},
	"o3-mini": {
		input_cost_per_token: 1e-6,
		output_cost_per_token: 4e-6,
		output_cost_per_reasoning_token: 8e-6,
	},
	"text-embedding": { input_cost_per_token: 1e-7 },
	"not-a-model": "text",
};

describe("modelKey", () => {
	it("reduces ids and labels alike", () => {
		expect(
			[
				"claude-opus-4-5",
				"claude-opus-4-5-20251101",
				"claude-opus-4-5[1m]",
				"vertex_ai/claude-opus-4-5@20251101",
				"Claude Opus 4.5",
				"gpt-4o-2024-08-06",
				"Orchestrator (Neon)",
				"",
			].map(modelKey),
		).toEqual([
			"claude-opus-4-5",
			"claude-opus-4-5",
			"claude-opus-4-5",
			"claude-opus-4-5",
			"claude-opus-4-5",
			"gpt-4o",
			"orchestrator-neon",
			"",
		]);
	});
});

describe("price table", () => {
	const table = parsePriceTable(list);

	it("keeps the chat models, a bare name winning over a prefixed one", () => {
		expect(Object.keys(table).sort()).toEqual([
			"claude-opus-4-5",
			"gpt-5",
			"o3-mini",
			"sample-spec",
		]);
		expect(table["gpt-5"]?.input).toBe(1.25e-6);
		expect(table["claude-opus-4-5"]?.cacheWrite).toBe(6.25e-6);
	});

	it("finds a price by the name an agent gave, and none for an unknown model", () => {
		expect(priceOf(table, "Claude Opus 4.5")?.output).toBe(2.5e-5);
		expect(priceOf(table, "claude-opus-4-5-20251101")?.input).toBe(5e-6);
		expect(priceOf(table, "Auto")).toBeUndefined();
	});

	it("prices each bucket at its own rate, else at the input or output rate", () => {
		const tokens = {
			input: 1000,
			output: 100,
			reasoning: 50,
			cacheRead: 10_000,
			cacheWrite: 2000,
		};
		const opus = table["claude-opus-4-5"];
		const gpt = table["gpt-5"];
		const o3 = table["o3-mini"];
		if (!opus || !gpt || !o3) throw new Error("missing");
		// 1000*5e-6 + 100*2.5e-5 + 50*2.5e-5 + 10000*5e-7 + 2000*6.25e-6
		expect(costOf(tokens, opus)).toBeCloseTo(0.02875);
		// No write rate: writes cost as input.
		expect(costOf(tokens, gpt)).toBeCloseTo(
			1000 * 1.25e-6 + 150 * 1e-5 + 10_000 * 1.25e-7 + 2000 * 1.25e-6,
		);
		// A rate of its own for reasoning.
		expect(costOf({ ...tokens, reasoning: 50 }, o3)).toBeCloseTo(
			1000 * 1e-6 + 100 * 4e-6 + 50 * 8e-6 + 12_000 * 1e-6,
		);
		expect(costOf({ ...tokens, reasoning: null }, opus)).toBeCloseTo(0.0275);
	});
});

describe("price source", () => {
	let dir: string | undefined;
	afterEach(async () => {
		if (dir !== undefined) await rm(dir, { recursive: true, force: true });
		dir = undefined;
	});
	const log = createLogger(() => {}, "core");
	const setup = async () => {
		dir = await mkdtemp(join(tmpdir(), "yaa-prices-"));
		return join(dir, "prices.json");
	};
	const DAY = 24 * 60 * 60 * 1000;

	it("answers at once, fetches in the background, says so and keeps the rates for a day", async () => {
		const file = await setup();
		let time = 1_000_000;
		const fetchList = vi.fn(async () => list);
		const changed = vi.fn();
		const options = { file, log, changed, fetchList, now: () => time };
		const source = createPriceSource(options);
		expect(await source.current()).toEqual({});
		await vi.waitFor(() => expect(changed).toHaveBeenCalledTimes(1));
		expect(Object.keys(await source.current())).toContain("gpt-5");
		time += DAY - 1;
		await source.current();
		expect(fetchList).toHaveBeenCalledTimes(1);
		await vi.waitFor(async () =>
			expect(JSON.parse(await readFile(file, "utf8"))).toMatchObject({
				fetchedAt: 1_000_000,
			}),
		);
		// A new start reads the file, not the network.
		const again = createPriceSource(options);
		expect(Object.keys(await again.current())).toContain("gpt-5");
		expect(fetchList).toHaveBeenCalledTimes(1);
	});

	it("keeps the old rates when a refresh fails, and tries again later", async () => {
		const file = await setup();
		await writeFile(
			file,
			JSON.stringify({
				fetchedAt: 0,
				prices: { old: { input: 1, output: 2 } },
			}),
		);
		let time = DAY + 1;
		const fetchList = vi.fn(async () => {
			throw new Error("offline");
		});
		const changed = vi.fn();
		const source = createPriceSource({
			file,
			log,
			changed,
			fetchList,
			now: () => time,
		});
		expect(Object.keys(await source.current())).toEqual(["old"]);
		await vi.waitFor(() => expect(fetchList).toHaveBeenCalledTimes(1));
		await source.current();
		expect(fetchList).toHaveBeenCalledTimes(1);
		time += 60 * 60 * 1000;
		await source.current();
		await vi.waitFor(() => expect(fetchList).toHaveBeenCalledTimes(2));
		expect(Object.keys(await source.current())).toEqual(["old"]);
		expect(changed).not.toHaveBeenCalled();
	});
});
