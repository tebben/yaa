import {
	type BranchStage,
	commitLabel,
	type SyncStep,
} from "@yaa/contracts/branch-stage";
import type { RepoState } from "@yaa/contracts/git";

export type FootAction = {
	kind: "commit" | SyncStep["kind"] | "request" | "merge" | "finish";
	label: string;
	// What a sync runs.
	sync?: SyncStep | undefined;
	// A line above the message box on what the button leads to, when that is
	// not plain from its label.
	hint?: string | undefined;
};

type FootInput = {
	stage: BranchStage | undefined;
	// What there is to push or pull, apart from the stage.
	sync: SyncStep | undefined;
	// Files staged, and files with any change.
	staged: number;
	changed: number;
	state: RepoState | undefined;
	// The host's word for a request: "pull request".
	singular: string;
};

const commits = (count: number) =>
	count === 1 ? "1 commit" : `${count} commits`;

// The git panel's main button. With a stage it is the branch's next step, the
// one the pull request panel offers too; without one, on the default branch
// or a repository no connector serves, it commits or syncs as it always did.
export const footAction = ({
	stage,
	sync,
	staged,
	changed,
	state,
	singular,
}: FootInput): FootAction => {
	const commit: FootAction = {
		kind: "commit",
		label: commitLabel(staged, changed),
	};
	if (stage === undefined) {
		return changed > 0 || sync === undefined
			? commit
			: { kind: sync.kind, label: sync.label, sync };
	}
	switch (stage.next) {
		case "commit":
			return commit;
		case "sync":
			return stage.sync === undefined
				? commit
				: { kind: stage.sync.kind, label: stage.sync.label, sync: stage.sync };
		case "request": {
			const upstream = state?.upstream ?? null;
			const ahead = state?.base?.ahead ?? 0;
			if (upstream === null) {
				return {
					kind: "request",
					label: `Publish and create ${singular}`,
					hint: `${commits(ahead)}, not published yet. The ${singular} panel publishes them.`,
				};
			}
			return {
				kind: "request",
				label:
					upstream.ahead > 0
						? `Push and create ${singular}`
						: `Create ${singular}`,
			};
		}
		case "merge":
			return {
				kind: "merge",
				label: `Merge ${singular}`,
				hint:
					stage.request === null
						? undefined
						: `#${stage.request.number} has all of the branch. Its panel says when it can merge.`,
			};
		case "finish":
			return {
				kind: "finish",
				label: "Archive or delete worktree",
				hint:
					stage.request === null
						? undefined
						: `Merged in #${stage.request.number}. Deleting removes the worktree, its branch and the branch on the remote.`,
			};
	}
};
