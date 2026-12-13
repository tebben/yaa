import type { CoreProtocol } from "@yaa/contracts/core-protocol";
import type { GitRun, GitTask } from "@yaa/contracts/git";
import type { gitRequests } from "@yaa/contracts/git-protocol";
import type { Worktree } from "@yaa/contracts/projects";
import type { Caller, Handlers } from "@yaa/contracts/server";
import type { GeneratedText } from "../generate/generated-text.ts";
import type { GitService } from "./git-service.ts";

export type GitRequestsOptions = {
	worktree(id: string): Pick<Worktree, "path">;
	// The default branch of the worktree's project.
	defaultBranch(worktree: string): string;
	// Whether an agent is in a turn in the worktree.
	busy(worktree: string): boolean;
	git: Pick<
		GitService,
		| "files"
		| "ignored"
		| "ignoredFiles"
		| "lastChange"
		| "changes"
		| "read"
		| "change"
		| "commit"
		| "branchSubjects"
		| "branchChanges"
		| "state"
		| "perform"
		| "cancel"
		| "branches"
		| "stashes"
		| "stashFiles"
		| "log"
		| "details"
		| "pushedCommit"
	>;
	generate: Pick<GeneratedText, "commitMessage" | "changeRequest">;
	// A worktree's fetch or push started, printed or ended.
	task(worktree: string, task: GitTask | null): void;
	// A push of the worktree's branch went through, so its request has news.
	pushed(worktree: string): void;
};

export type GitRequestHandlers = Pick<
	Handlers<CoreProtocol, [Caller]>,
	keyof typeof gitRequests
>;

// What rewrites files under an agent that is working on them.
const REWRITES: ReadonlySet<GitRun["kind"]> = new Set([
	"pull",
	"update",
	"stash",
	"stashApply",
]);

// Core's answers to what views ask about their worktrees' git
// (docs/spec/06-git-review-pr.md).
export const createGitRequests = ({
	worktree,
	defaultBranch,
	busy,
	git,
	generate,
	task,
	pushed,
}: GitRequestsOptions): GitRequestHandlers => {
	const pathOf = (id: string) => worktree(id).path;
	return {
		"git.files": (params) => git.files(pathOf(params.worktree)),
		"git.ignored": async (params) => ({
			paths: await git.ignored(pathOf(params.worktree)),
		}),
		"git.ignoredFiles": (params) => git.ignoredFiles(pathOf(params.worktree)),
		"git.lastChange": async ({ worktree, path }) => ({
			change: await git.lastChange(pathOf(worktree), path),
		}),
		"git.branchChanges": ({ worktree, target }) =>
			git.branchChanges(pathOf(worktree), target ?? defaultBranch(worktree)),
		"git.changes": async (params) => ({
			changes: await git.changes(pathOf(params.worktree)),
		}),
		"git.read": ({ worktree, source, path }) =>
			git.read(pathOf(worktree), source, path),
		"git.change": async ({ worktree, action, section, paths }) => {
			await git.change(pathOf(worktree), action, section, paths);
			return {};
		},
		"git.commit": async ({ worktree, message }) => {
			await git.commit(pathOf(worktree), message);
			return {};
		},
		"git.generateMessage": async ({ worktree, hint }) => ({
			message: await generate.commitMessage(worktree, pathOf(worktree), hint),
		}),
		"git.branchSubjects": async ({ worktree, target }) => ({
			subjects: await git.branchSubjects(pathOf(worktree), target),
		}),
		"git.generateRequest": ({ worktree, target, hint }) =>
			generate.changeRequest(worktree, pathOf(worktree), target, hint),
		"git.state": ({ worktree }) =>
			git.state(pathOf(worktree), defaultBranch(worktree)),
		"git.run": async ({ worktree, run }) => {
			if (REWRITES.has(run.kind) && busy(worktree)) {
				throw new Error("Wait for the agent's turn to end first");
			}
			const result = await git.perform(pathOf(worktree), run, {
				defaultBranch: defaultBranch(worktree),
				report: (current) => task(worktree, current),
			});
			if (run.kind === "push") pushed(worktree);
			return result;
		},
		"git.cancel": ({ worktree }) => {
			git.cancel(pathOf(worktree));
			return {};
		},
		"git.branches": ({ worktree }) => git.branches(pathOf(worktree)),
		"git.stashes": async ({ worktree }) => ({
			stashes: await git.stashes(pathOf(worktree)),
		}),
		"git.stashFiles": async ({ worktree, stash }) => ({
			files: await git.stashFiles(pathOf(worktree), stash),
		}),
		"git.log": ({ worktree, scope, limit }) =>
			git.log(pathOf(worktree), scope, limit, defaultBranch(worktree)),
		"git.details": ({ worktree, commit }) =>
			git.details(pathOf(worktree), commit),
		"git.pushedCommit": async ({ worktree, path, source }) => ({
			at: await git.pushedCommit(pathOf(worktree), path, source),
		}),
	};
};
