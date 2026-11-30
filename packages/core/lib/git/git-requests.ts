import type { CoreProtocol } from "@yaa/contracts/core-protocol";
import type { gitRequests } from "@yaa/contracts/git-protocol";
import type { Worktree } from "@yaa/contracts/projects";
import type { Caller, Handlers } from "@yaa/contracts/server";
import type { GeneratedText } from "../generate/generated-text.ts";
import type { GitService } from "./git-service.ts";

export type GitRequestsOptions = {
	worktree(id: string): Pick<Worktree, "path">;
	git: Pick<
		GitService,
		"files" | "ignored" | "changes" | "read" | "change" | "commit"
	>;
	generate: Pick<GeneratedText, "commitMessage">;
};

export type GitRequestHandlers = Pick<
	Handlers<CoreProtocol, [Caller]>,
	keyof typeof gitRequests
>;

// Core's answers to what views ask about their worktrees' git
// (docs/spec/06-git-review-pr.md).
export const createGitRequests = ({
	worktree,
	git,
	generate,
}: GitRequestsOptions): GitRequestHandlers => {
	const pathOf = (id: string) => worktree(id).path;
	return {
		"git.files": (params) => git.files(pathOf(params.worktree)),
		"git.ignored": async (params) => ({
			paths: await git.ignored(pathOf(params.worktree)),
		}),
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
			message: await generate.commitMessage(pathOf(worktree), hint),
		}),
	};
};
