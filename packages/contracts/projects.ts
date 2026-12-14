import * as z from "zod";
import { gitOperation } from "./git.ts";
import { issueRef } from "./issue-tracker.ts";
import { permissionMode } from "./permission-modes.ts";
import { changeRequestState } from "./source-control.ts";

// The latest change request of a worktree's branch as core last saw it,
// kept after the host's list has moved on and after the worktree is
// removed, so the overview and left menu still show it
// (docs/spec/06-git-review-pr.md).
export const worktreeRequest = z.object({
	number: z.number().int().positive(),
	state: changeRequestState,
	url: z.string(),
	headSha: z.string(),
});

// A git worktree of a project (docs/spec/02-worktrees.md). `index` is its
// stable YAA_WORKTREE_INDEX: 0 for the project's main checkout, and for a
// worktree yaa created or adopted the lowest number from 1 up that no other
// worktree of the project held when it was listed. `branch` is the one git
// has checked out there, as core last read it. An archived worktree is put away:
// nothing runs in it, and its folder, branch, chats and layout are kept
// until it is restored or deleted. Its agents run in its permission mode,
// or without one in the default of the `agents.permissionMode` setting. A
// worktree started from an issue keeps it (docs/spec/04-connectors.md).
export const worktree = z.object({
	id: z.string(),
	branch: z.string(),
	path: z.string(),
	index: z.number().int().nonnegative(),
	archived: z.boolean(),
	permissionMode: permissionMode.exactOptional(),
	issue: issueRef.exactOptional(),
	request: worktreeRequest.exactOptional(),
});

const port = z.int().min(1).max(65535);

// Where yaa stands with an SSH host: `problem` is ssh's reason for a
// connection that failed or was lost.
export const sshConnection = z.object({
	state: z.enum(["connecting", "connected", "disconnected"]),
	problem: z.string().nullable(),
});

// A git repository added by folder (docs/spec/02-worktrees.md). `path` is
// the main checkout's folder, where the default branch lives. `worktrees`
// starts with the main checkout, then the ones yaa created, oldest first.
// An SSH project has `ssh`: the host its folders are on, as ssh is given
// it, where the connection stands, and the host's ports that are forwarded
// to the same ports of this machine.
export const project = z.object({
	id: z.string(),
	name: z.string(),
	path: z.string(),
	defaultBranch: z.string(),
	worktrees: z.array(worktree),
	ssh: z
		.object({
			host: z.string(),
			connection: sshConnection,
			forwards: z.array(port),
		})
		.exactOptional(),
});

// Adding fails, with a reason the user can act on, when the folder is not
// in a git repository or the project is already in the list. A folder in a
// checkout of the project other than its main one adds that checkout as a
// worktree too, `worktree`, as adopting it does.
export const addProjectResult = z.union([
	z.object({ project, worktree: worktree.exactOptional() }),
	z.object({ problem: z.string() }),
]);

export const createWorktreeResult = z.union([
	z.object({ worktree }),
	z.object({ problem: z.string() }),
]);

// A checkout git has of a project that yaa does not list: its folder and
// the branch there, null when detached.
export const foundWorktree = z.object({
	path: z.string(),
	branch: z.string().nullable(),
});

// A checkout made outside yaa, now listed as a worktree of `project`.
export const adoptWorktreeResult = z.union([
	z.object({ project: z.string(), worktree }),
	z.object({ problem: z.string() }),
]);

// The worktree of a change request's branch, and how it came to be: one yaa
// listed, one git had that yaa now lists, or a new one. `note` says what
// the user should know, such as a branch that is not at the request's head.
export const refWorktreeResult = z.union([
	z.object({
		worktree,
		how: z.enum(["listed", "adopted", "created"]),
		note: z.string().exactOptional(),
	}),
	z.object({ problem: z.string() }),
]);

// What `git status` says about a checkout: the branch checked out (null
// when detached), its upstream if any, how far it is ahead of and behind
// the upstream, how many files have uncommitted changes, untracked and
// conflicted ones included, how many of those are conflicted, and what git
// stopped in the middle of.
export const branchStatus = z.object({
	branch: z.string().nullable(),
	upstream: z.string().nullable(),
	ahead: z.number().int().nonnegative(),
	behind: z.number().int().nonnegative(),
	changes: z.number().int().nonnegative(),
	conflicts: z.number().int().nonnegative(),
	operation: gitOperation.nullable(),
});

// What deleting a worktree would lose: uncommitted changes, commits on its
// branch that are neither on the default branch nor on a remote, and its
// chats. A folder removed outside yaa has nothing to lose. `merged` is the
// number of the merged request whose head is the branch's tip: its commits
// are on the target then, even when squashed or rebased and the host deleted
// the branch, so none count as unpushed, and deleting deletes the branch's
// upstream, `remoteBranch`, too.
export const deleteCheck = z.object({
	folder: z.boolean(),
	changes: z.number().int().nonnegative(),
	unpushed: z.number().int().nonnegative(),
	chats: z.number().int().nonnegative(),
	remoteBranch: z.string().nullable(),
	merged: z.number().int().positive().nullable(),
});

// Where the window is: a project's overview, or one of its worktrees.
export const place = z.object({
	project: z.string(),
	worktree: z.string().optional(),
});

export type Worktree = z.infer<typeof worktree>;
export type WorktreeRequest = z.infer<typeof worktreeRequest>;
export type Place = z.infer<typeof place>;
export type Project = z.infer<typeof project>;
export type SshConnection = z.infer<typeof sshConnection>;
export type AddProjectResult = z.infer<typeof addProjectResult>;
export type CreateWorktreeResult = z.infer<typeof createWorktreeResult>;
export type FoundWorktree = z.infer<typeof foundWorktree>;
export type AdoptWorktreeResult = z.infer<typeof adoptWorktreeResult>;
export type RefWorktreeResult = z.infer<typeof refWorktreeResult>;
export type BranchStatus = z.infer<typeof branchStatus>;
export type DeleteCheck = z.infer<typeof deleteCheck>;
