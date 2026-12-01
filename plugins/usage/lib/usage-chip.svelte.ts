import { errorMessage } from "@yaa/contracts/errors";
import { modelName } from "@yaa/contracts/model-name";
import type { UsageGroup } from "@yaa/contracts/usage-protocol";
import type { FooterItemContext } from "@yaa/plugin-api/ui";
import { SvelteMap } from "svelte/reactivity";
import { totalUsage, usageText } from "./figures.ts";

// What the footer chip shows of its worktree's usage.
export const createUsageChip = ({ usage, providers }: FooterItemContext) => {
	let groups = $state.raw<readonly UsageGroup[]>([]);
	let problem = $state<string>();
	const titles = new SvelteMap<string, string>();

	usage.watch(
		(read) => {
			groups = read;
			problem = undefined;
		},
		(reason) => {
			problem = errorMessage(reason);
		},
	);
	// Without them, a provider is named by its id.
	providers().then(
		(listed) => {
			for (const { id, title } of listed) titles.set(id, title);
		},
		(reason: unknown) => {
			problem = errorMessage(reason);
		},
	);

	const total = $derived(totalUsage(groups));

	return {
		get problem() {
			return problem;
		},
		// Undefined before the worktree's first turn ends.
		get label() {
			return groups.length === 0
				? undefined
				: usageText(total, { cached: false });
		},
		get total() {
			return usageText(total, { cached: true });
		},
		get breakdown() {
			return groups.map((group) => {
				const provider = titles.get(group.provider) ?? group.provider;
				return {
					key: JSON.stringify([group.provider, group.model]),
					name:
						group.model === null
							? provider
							: `${provider} · ${modelName(group.model)}`,
					figures: usageText(group, { cached: true }),
				};
			});
		},
	};
};
