import { fuzzyMatch } from "@yaa/commands/fuzzy-match";
import { errorMessage } from "@yaa/contracts/errors";
import type { UpdateMethod } from "@yaa/contracts/git";
import type { PanelContext } from "@yaa/plugin-api/ui";
import type { Repo } from "./repo.svelte.ts";
import { type SyncStep, syncStep, updateChoices } from "./sync.ts";

export type Question = {
	title: string;
	detail?: string;
	// The button that goes ahead.
	action: string;
	run(): void;
};

type BranchActionsOptions = {
	panel: PanelContext;
	repo: Repo;
	ask(question: Question): void;
	fail(problem: string): void;
};

// What the panel does with the branch as a whole: syncing it with its remote
// and taking in other branches.
export const createBranchActions = ({
	panel,
	repo,
	ask,
	fail,
}: BranchActionsOptions) => {
	const sync = (step: SyncStep) => {
		const upstream = repo.state?.upstream;
		if (step.kind !== "forcePush" || upstream == null) {
			void repo.run(...step.runs);
			return;
		}
		ask({
			title: `Force push over ${upstream.name}?`,
			detail: `Its ${upstream.behind === 1 ? "commit that is" : `${upstream.behind} commits that are`} not here ${upstream.behind === 1 ? "was" : "were"} on this branch before, as before a rebase. The push is refused if someone has pushed since the last fetch.`,
			action: "Force push",
			run: () => void repo.run(...step.runs),
		});
	};

	const update = (method: UpdateMethod, branch: string) =>
		void repo.run({ kind: "update", method, branch });

	// Asks for a branch in the palette, then takes it in.
	const pick = async (method: UpdateMethod) => {
		try {
			const { local, remote } = await panel.git.branches();
			const branches = [...local, ...remote].filter(
				(name) => name !== repo.state?.branch,
			);
			panel.pick({
				label: method === "merge" ? "Merge a branch" : "Rebase onto a branch",
				placeholder:
					method === "merge" ? "Branch to merge in" : "Branch to rebase onto",
				items: (query) =>
					fuzzyMatch(query, branches, (name) => name).map((name) => ({
						id: name,
						label: name,
						mono: true,
					})),
				empty: () => "No matching branches",
				accept: ({ id }) => update(method, id),
			});
		} catch (error) {
			fail(errorMessage(error));
		}
	};

	// The default way of updating from the default branch.
	const updateFromBase = () => {
		const state = repo.state;
		if (state?.base == null || state.base.behind === 0) return;
		const [first] = updateChoices(state, repo.updateSetting, state.base.name);
		update(first.method, state.base.name);
	};

	return {
		get step() {
			return repo.state && syncStep(repo.state);
		},
		sync,
		syncNow() {
			const step = repo.state && syncStep(repo.state);
			if (step !== undefined) sync(step);
		},
		fetch: () => void repo.run({ kind: "fetch" }),
		update,
		updateFromBase,
		pick: (method: UpdateMethod) => void pick(method),
	};
};

export type BranchActions = ReturnType<typeof createBranchActions>;
