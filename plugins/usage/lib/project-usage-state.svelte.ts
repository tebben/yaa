import { errorMessage } from "@yaa/contracts/errors";
import type { ProjectWorktreeUsage } from "@yaa/contracts/usage-protocol";
import type { ProjectPanelContext } from "@yaa/plugin-api/ui";
import { parseRange, type RangeKey, rangeDays } from "./overview.ts";

// Shared time-range persistence and project usage subscription for overview
// panels.
export const createProjectUsageState = (
	panel: Pick<ProjectPanelContext, "storage" | "usage">,
	storageKey: string,
) => {
	let range = $state<RangeKey>();
	let worktrees = $state.raw<readonly ProjectWorktreeUsage[]>([]);
	let loaded = $state(false);
	let problem = $state<string>();

	void panel.storage.get(storageKey).then(
		(stored) => {
			range = parseRange(stored);
		},
		(reason: unknown) => {
			range = "7d";
			problem = errorMessage(reason);
		},
	);

	$effect(() => {
		if (range === undefined) return;
		const subscription = panel.usage.watch(
			rangeDays(range),
			(read) => {
				worktrees = read;
				loaded = true;
				problem = undefined;
			},
			(reason) => {
				problem = errorMessage(reason);
			},
		);
		return () => subscription.dispose();
	});

	return {
		get range(): RangeKey {
			return range ?? "7d";
		},
		get worktrees() {
			return worktrees;
		},
		get loaded() {
			return loaded;
		},
		get problem() {
			return problem;
		},
		setRange(next: string) {
			const parsed = parseRange(next);
			if (parsed === range) return;
			range = parsed;
			panel.storage.set(storageKey, parsed).catch((reason: unknown) => {
				problem = errorMessage(reason);
			});
		},
	};
};
