import { errorMessage } from "@yaa/contracts/errors";
import { modelName } from "@yaa/contracts/model-name";
import type { ProjectPanelContext } from "@yaa/plugin-api/ui";
import { SvelteMap } from "svelte/reactivity";
import { formatTime, tokenSummary, totalUsage } from "./figures.ts";
import { groupByModel } from "./overview.ts";
import { createProjectUsageState } from "./project-usage-state.svelte.ts";

export const createUsagePanel = (panel: ProjectPanelContext) => {
	const usage = createProjectUsageState(panel, "usageRange");
	const titles = new SvelteMap<string, string>();
	let providerProblem = $state<string>();

	panel.providers().then(
		(listed) => {
			for (const { id, title } of listed) titles.set(id, title);
		},
		(reason: unknown) => {
			providerProblem = errorMessage(reason);
		},
	);

	const groups = $derived(groupByModel(usage.worktrees));
	const total = $derived(totalUsage(groups));
	const items = $derived(
		groups.map((group) => {
			const provider = titles.get(group.provider) ?? group.provider;
			const share =
				total.agentTime > 0
					? `${Math.max(2, Math.round((group.agentTime / total.agentTime) * 100))}%`
					: "0%";
			return {
				key: JSON.stringify([group.provider, group.model]),
				name:
					group.model === null
						? provider
						: `${provider} · ${modelName(group.model)}`,
				time: formatTime(group.agentTime),
				tokens: tokenSummary(group.tokens) ?? "No token counts reported",
				share,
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
		get totalTime() {
			return formatTime(total.agentTime);
		},
		get totalTokens() {
			return tokenSummary(total.tokens);
		},
		get problem() {
			return usage.problem ?? providerProblem;
		},
	};
};
