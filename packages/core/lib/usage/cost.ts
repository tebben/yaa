import type { UsageTokens } from "@yaa/contracts/usage-protocol";
import type { ModelPrice } from "./price-table.ts";

// What the tokens cost at the model's list price, in US dollars
// (docs/decisions/0103-usage-cost-estimate.md). Reasoning is priced as output
// unless the model has a rate of its own; cache reads and writes as input
// unless it has theirs.
export const costOf = (tokens: UsageTokens, price: ModelPrice): number =>
	tokens.input * price.input +
	tokens.output * price.output +
	(tokens.reasoning ?? 0) * (price.reasoning ?? price.output) +
	tokens.cacheRead * (price.cacheRead ?? price.input) +
	tokens.cacheWrite * (price.cacheWrite ?? price.input);
