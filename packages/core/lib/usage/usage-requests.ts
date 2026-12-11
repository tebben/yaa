import type { CoreProtocol } from "@yaa/contracts/core-protocol";
import type { Handlers } from "@yaa/contracts/server";
import type { UsageGroup, usageRequests } from "@yaa/contracts/usage-protocol";
import type { StoredGroup, UsageStore } from "../storage/usage-store.ts";
import { costOf } from "./cost.ts";
import type { PriceSource } from "./price-source.ts";
import { type PriceTable, priceOf } from "./price-table.ts";

// Cost is worked out here, when read, so a corrected price changes old figures
// (docs/decisions/0103-usage-cost-estimate.md).
const priced = (group: StoredGroup, prices: PriceTable): UsageGroup => {
	const price =
		group.tokens === null || group.model === null
			? undefined
			: priceOf(prices, group.model);
	return {
		...group,
		cost:
			group.tokens === null || price === undefined
				? null
				: costOf(group.tokens, price),
	};
};

export const createUsageRequests = (
	usage: Pick<UsageStore, "worktree" | "project">,
	prices: Pick<PriceSource, "current">,
): Pick<
	Handlers<CoreProtocol>,
	Exclude<keyof typeof usageRequests, "usage.quota">
> => ({
	"usage.worktree": async ({ worktree }) => {
		const table = await prices.current();
		return {
			groups: usage.worktree(worktree).map((group) => priced(group, table)),
		};
	},
	"usage.project": async ({ project, since }) => {
		const table = await prices.current();
		return {
			worktrees: usage.project(project, since).map((entry) => ({
				...entry,
				groups: entry.groups.map((group) => priced(group, table)),
			})),
		};
	},
});
