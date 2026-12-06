import type { RequestUsage } from "@yaa/contracts/providers";
import type { TokenReport, UsageTokens } from "@yaa/contracts/usage-protocol";
import { usageTokens } from "./work-usage.ts";

// What a stretch of work's requests used, summed for each model that served
// any, in the order the models first served one
// (docs/decisions/0107-provider-reads-its-own-usage.md). A request is mapped
// to the five buckets as its provider's report maps (0104); one that comes out
// short of its own parts counts no tokens.
export const usageByModel = (
	requests: readonly RequestUsage[],
	report: TokenReport,
): { model: string; tokens: UsageTokens }[] => {
	const byModel = new Map<string, UsageTokens>();
	for (const { model, tokens } of requests) {
		const request = usageTokens(tokens, report);
		if (request === undefined) continue;
		const sum = byModel.get(model);
		byModel.set(
			model,
			sum === undefined
				? request
				: {
						input: sum.input + request.input,
						output: sum.output + request.output,
						reasoning:
							sum.reasoning === null && request.reasoning === null
								? null
								: (sum.reasoning ?? 0) + (request.reasoning ?? 0),
						cacheRead: sum.cacheRead + request.cacheRead,
						cacheWrite: sum.cacheWrite + request.cacheWrite,
					},
		);
	}
	return [...byModel].map(([model, tokens]) => ({ model, tokens }));
};
