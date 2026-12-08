// Where a worktree's branch stands on its way to the default branch, and the
// one thing to do next, which the git and pull request panels both offer
// (docs/spec/06-git-review-pr.md).
import type { GitRun, RepoState } from "./git.ts";
import type { ChangeRequestState } from "./source-control.ts";

export type SyncStep = {
	kind: "publish" | "push" | "forcePush" | "pull" | "pullAndPush";
	label: string;
	// What the button runs, in order; a step that stops on conflicts ends it.
	runs: GitRun[];
};

const commits = (count: number) =>
	`${count} ${count === 1 ? "commit" : "commits"}`;

const push: GitRun = { kind: "push", force: false };

// The one thing to do about the upstream, if there is anything.
export const syncStep = (state: RepoState): SyncStep | undefined => {
	const { branch, upstream, publishRemote, operation, defaultBranch } = state;
	if (branch === null || operation !== null) return undefined;
	if (upstream === null) {
		return publishRemote === null
			? undefined
			: { kind: "publish", label: "Publish branch", runs: [push] };
	}
	const { ahead, behind, rewritten, name } = upstream;
	// Core refuses to force push the default branch, so its upstream's old
	// commits are pulled.
	const isDefault = name.endsWith(`/${defaultBranch}`);
	if (ahead > 0 && behind > 0) {
		return rewritten && !isDefault
			? {
					kind: "forcePush",
					label: `Force push ${commits(ahead)}`,
					runs: [{ kind: "push", force: true }],
				}
			: {
					kind: "pullAndPush",
					label: `Pull with rebase ↓${behind}, then push ↑${ahead}`,
					runs: [{ kind: "pull", method: "rebase" }, push],
				};
	}
	if (behind > 0) {
		return {
			kind: "pull",
			label: `Pull ${commits(behind)}`,
			runs: [{ kind: "pull", method: "fastForward" }],
		};
	}
	return ahead > 0
		? { kind: "push", label: `Push ${commits(ahead)}`, runs: [push] }
		: undefined;
};

const files = (count: number) => `${count} ${count === 1 ? "file" : "files"}`;

// What committing takes, said on its button: the staged files, or with none
// staged every changed file, which the commit stages first.
export const commitLabel = (staged: number, changed: number): string => {
	if (staged > 0) {
		return staged < changed
			? `Commit ${staged} staged ${staged === 1 ? "file" : "files"}`
			: `Commit ${files(staged)}`;
	}
	return changed > 0 ? `Stage and commit ${files(changed)}` : "Commit";
};

// The steps from a worktree's first change to its end, in order.
export const STAGE_STEPS = [
	"commit",
	"push",
	"request",
	"merge",
	"finish",
] as const;

export type StageStep = (typeof STAGE_STEPS)[number];

// The branch's latest change request, as its host says.
export type StageRequest = { number: number; state: ChangeRequestState };

// What a button does next: commit, sync with the upstream (`sync` says how),
// create a request, merge it or finish the worktree.
export type NextStep = "commit" | "sync" | "request" | "merge" | "finish";

export type BranchStage = {
	// Each step, and whether what is there now has been through it. A later
	// step can be done while an earlier one is not, as when work goes on after
	// the request was made.
	steps: readonly { step: StageStep; done: boolean }[];
	// The first step not done.
	now: StageStep;
	next: NextStep;
	// What syncing runs, when there is anything to sync.
	sync: SyncStep | undefined;
	request: StageRequest | null;
};

export type StageInput = {
	state: RepoState;
	// Files with uncommitted changes, staged or not.
	changes: number;
	// The branch's latest request; null without one.
	request: StageRequest | null;
};

const LIVE: ReadonlySet<ChangeRequestState> = new Set(["open", "draft"]);

// Where the branch stands, worked out anew from what is true now, so the
// stage follows whoever moved it, the user or an agent. Undefined on the
// default branch, a detached checkout, or while git is in the middle of
// something, where the panels offer what they always did.
export const branchStage = ({
	state,
	changes,
	request,
}: StageInput): BranchStage | undefined => {
	const { base, upstream, branch, operation } = state;
	if (branch === null || operation !== null || base === null) return undefined;
	const merged = request?.state === "merged";
	const live = request !== null && LIVE.has(request.state);
	const sync = syncStep(state);
	const done: Record<StageStep, boolean> = {
		commit: merged || (changes === 0 && (base.ahead > 0 || live)),
		push:
			merged ||
			(upstream !== null &&
				upstream.ahead === 0 &&
				upstream.behind === 0 &&
				(base.ahead > 0 || live)),
		request: merged || live,
		merge: merged,
		finish: false,
	};
	const steps = STAGE_STEPS.map((step) => ({ step, done: done[step] }));
	const now = STAGE_STEPS.find((step) => !done[step]) ?? "finish";
	const next = ((): NextStep => {
		if (merged) return "finish";
		if (changes > 0) return "commit";
		// Commits on the upstream come in before anything goes out.
		if (sync !== undefined && sync.kind !== "push" && sync.kind !== "publish") {
			return "sync";
		}
		// Creating the request publishes and pushes the branch first.
		if (!live) return base.ahead > 0 ? "request" : "commit";
		return sync === undefined ? "merge" : "sync";
	})();
	return { steps, now, next, sync, request };
};
