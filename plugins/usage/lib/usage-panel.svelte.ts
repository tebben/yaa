import { modelName } from "@yaa/contracts/model-name";
import type { ProjectPanelContext } from "@yaa/plugin-api/ui";
import {
	formatCost,
	formatCount,
	formatTime,
	outputTokens,
	totalTokens,
	totalUsage,
} from "./figures.ts";
import { groupByModel } from "./overview.ts";
import { createProjectUsageState } from "./project-usage-state.svelte.ts";
import { createProviderTitles } from "./provider-titles.svelte.ts";

export const createUsagePanel = (panel: ProjectPanelContext) => {
	const usage = createProjectUsageState(panel, "usageRange");
	const providers = createProviderTitles(panel.providers);

	const groups = $derived(groupByModel(usage.worktrees));
	const total = $derived(totalUsage(groups));
	const count = (value: number | null | undefined) =>
		value === undefined || value === null ? "—" : formatCount(value);
	const items = $derived(
		groups.map((group) => {
			const share =
				total.cost !== null && total.cost > 0 && group.cost !== null
					? Math.round((group.cost / total.cost) * 100)
					: 0;
			return {
				key: JSON.stringify([group.provider, group.model]),
				model: group.model === null ? "Unknown model" : modelName(group.model),
				provider: providers.title(group.provider),
				input: count(group.tokens?.input),
				output: count(group.tokens && outputTokens(group.tokens)),
				total: count(group.tokens && totalTokens(group.tokens)),
				cost: formatCost(group),
				unpriced: group.unpriced,
				share: `${share}%`,
			};
		}),
	);

	return {
		get range() {
			return usage.range;
		},
		setRange: usage.setRange,
		get loaded() {
			return usage.loaded;
		},
		get items() {
			return items;
		},
		get cost() {
			return formatCost(total);
		},
		get unpriced() {
			return total.unpriced;
		},
		// The four tiles under the cost.
		get tiles() {
			return [
				{
					label: "Total tokens",
					value: count(total.tokens && totalTokens(total.tokens)),
				},
				{ label: "Agent time", value: formatTime(total.agentTime) },
				{ label: "Input", value: count(total.tokens?.input) },
				{
					label: "Output",
					value: count(total.tokens && outputTokens(total.tokens)),
				},
			];
		},
		get problem() {
			return usage.problem ?? providers.problem;
		},
	};
};
