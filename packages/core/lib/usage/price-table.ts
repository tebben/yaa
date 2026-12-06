import * as z from "zod";
import { modelKey } from "./model-key.ts";

// What a model costs per token, in US dollars. `cacheRead`, `cacheWrite` and
// `reasoning` are undefined where the table has no rate of its own
// (docs/decisions/0103-usage-cost-estimate.md).
export const modelPrice = z.strictObject({
	input: z.number().nonnegative(),
	output: z.number().nonnegative(),
	cacheRead: z.number().nonnegative().optional(),
	cacheWrite: z.number().nonnegative().optional(),
	reasoning: z.number().nonnegative().optional(),
});

export type ModelPrice = z.infer<typeof modelPrice>;

// Prices by model key.
export const priceTable = z.record(z.string(), modelPrice);

export type PriceTable = z.infer<typeof priceTable>;

// The fields of LiteLLM's `model_prices_and_context_window.json` that
// are used; an entry without both its main rates is no chat model, and is
// left out.
const litellmEntry = z.object({
	input_cost_per_token: z.number().nonnegative(),
	output_cost_per_token: z.number().nonnegative(),
	cache_read_input_token_cost: z.number().nonnegative().optional(),
	cache_creation_input_token_cost: z.number().nonnegative().optional(),
	output_cost_per_reasoning_token: z.number().nonnegative().optional(),
});

// The table from the parsed file, which is one object of model name to
// fields. A name with a provider prefix (`azure/gpt-5`) yields to the bare
// one, and the first of such names keeps the key.
export const parsePriceTable = (raw: unknown): PriceTable => {
	const entries = z.record(z.string(), z.unknown()).parse(raw);
	const table: PriceTable = {};
	for (const bare of [true, false]) {
		for (const [name, value] of Object.entries(entries)) {
			if (name.includes("/") === bare) continue;
			const key = modelKey(name);
			const entry = litellmEntry.safeParse(value);
			if (key === "" || key in table || !entry.success) continue;
			table[key] = {
				input: entry.data.input_cost_per_token,
				output: entry.data.output_cost_per_token,
				cacheRead: entry.data.cache_read_input_token_cost,
				cacheWrite: entry.data.cache_creation_input_token_cost,
				reasoning: entry.data.output_cost_per_reasoning_token,
			};
		}
	}
	return table;
};

// The price of a model by the name an agent gave it, if the table has one.
export const priceOf = (
	table: PriceTable,
	model: string,
): ModelPrice | undefined => table[modelKey(model)];
