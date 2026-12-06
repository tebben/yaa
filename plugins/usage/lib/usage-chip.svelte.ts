import { errorMessage } from "@yaa/contracts/errors";
import { modelName } from "@yaa/contracts/model-name";
import type { UsageGroup } from "@yaa/contracts/usage-protocol";
import type { FooterItemContext } from "@yaa/plugin-api/ui";
import { figuresOf, totalUsage, usageDetail, usageSummary } from "./figures.ts";
import { createProviderTitles } from "./provider-titles.svelte.ts";

// What the footer chip shows of its worktree's usage.
export const createUsageChip = ({ usage, providers }: FooterItemContext) => {
	let groups = $state.raw<readonly UsageGroup[]>([]);
	let problem = $state<string>();
	const titles = createProviderTitles(providers);

	usage.watch(
		(read) => {
			groups = read;
			problem = undefined;
		},
		(reason) => {
			problem = errorMessage(reason);
		},
	);
	const total = $derived(totalUsage(groups.map(figuresOf)));

	return {
		get problem() {
			return problem ?? titles.problem;
		},
		// Undefined before the worktree's first turn ends.
		get label() {
			return groups.length === 0 ? undefined : usageSummary(total);
		},
		get total() {
			return usageDetail(total);
		},
		get breakdown() {
			return groups.map((group) => {
				const provider = titles.title(group.provider);
				return {
					key: JSON.stringify([group.provider, group.model]),
					name:
						group.model === null
							? provider
							: `${provider} · ${modelName(group.model)}`,
					figures: usageDetail(figuresOf(group)),
				};
			});
		},
	};
};
