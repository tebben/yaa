import { type BranchStage, branchStage } from "@yaa/contracts/branch-stage";
import type { RepoState } from "@yaa/contracts/git";
import {
	type ChangeRequest,
	requestResource,
	type SourceControlMatch,
	sourceControlProtocol,
} from "@yaa/contracts/source-control";
import type { PanelContext } from "@yaa/plugin-api/ui";
import { onDestroy } from "svelte";

type StageOptions = {
	panel: PanelContext;
	state: () => RepoState | undefined;
	// Files with uncommitted changes; undefined until read.
	changes: () => number | undefined;
};

// Where the branch stands and its next step (docs/spec/06-git-review-pr.md),
// from the repository and the branch's request, which this reads from the
// same cache entry as the pull request panel, at no extra cost. Undefined
// until both are known, and always without a source-control connector.
export const createStage = ({ panel, state, changes }: StageOptions) => {
	let match = $state.raw<SourceControlMatch>();
	let request = $state.raw<ChangeRequest | null>();
	let watching: { dispose(): void } | undefined;
	let gone = false;

	panel.connectors.sourceControlFor(panel.project.id).then(
		(found) => {
			if (found === undefined || gone) return;
			match = found;
			watching = panel.connectors.watch(
				{
					connector: found.connector,
					repository: found.repo.fullPath,
					resource: requestResource(panel.worktree.branch),
					protocol: sourceControlProtocol,
					method: "sc.getRequest",
					params: { repo: found.repo, branch: panel.worktree.branch },
					priority: "active",
				},
				(snapshot) => {
					if (snapshot.data !== undefined) request = snapshot.data.request;
				},
			);
		},
		// Without a connector the panel offers what it always did.
		() => undefined,
	);
	onDestroy(() => {
		gone = true;
		watching?.dispose();
	});

	const stage = $derived.by((): BranchStage | undefined => {
		const repo = state();
		const count = changes();
		if (repo === undefined || count === undefined || request === undefined) {
			return undefined;
		}
		return branchStage({
			state: repo,
			changes: count,
			request:
				request === null
					? null
					: { number: request.number, state: request.state },
		});
	});

	return {
		get stage() {
			return stage;
		},
		// The host's short word for a request: PR, MR.
		get short() {
			return match?.terms.short ?? "PR";
		},
		get singular() {
			return match?.terms.singular ?? "pull request";
		},
		// The request's steps happen in its panel, which they bring into view.
		compose: () => panel.commands.run("pull-requests.request.compose"),
		merge: () => panel.commands.run("pull-requests.request.merge"),
		finish: () => panel.archiveOrDeleteWorktree(),
	};
};

export type Stage = ReturnType<typeof createStage>;
