// A repository as core reads it for plugins, and what a view can have core do
// with it (docs/spec/06-git-review-pr.md).
import * as z from "zod";
import { commitHash, gitChangeKind } from "./worktree-files.ts";

const count = z.number().int().nonnegative();

export const gitOperationKind = z.enum([
	"rebase",
	"merge",
	"cherryPick",
	"revert",
]);

// What git stopped in the middle of. A rebase counts its commits; `commit`
// and `subject` name the one it is applying.
export const gitOperation = z.object({
	kind: gitOperationKind,
	step: count.nullable(),
	total: count.nullable(),
	commit: z.string().nullable(),
	subject: z.string().nullable(),
});

// A long command core runs for a worktree, with the end of its output.
export const gitTask = z.object({
	kind: z.enum(["fetch", "push", "pull"]),
	output: z.string(),
});

export const repoState = z.object({
	// Null when the checkout is on no branch.
	branch: z.string().nullable(),
	operation: gitOperation.nullable(),
	// What the two sides of a conflict are called: `current` is what the
	// checkout holds, `incoming` what is being applied to it.
	sides: z.object({ current: z.string(), incoming: z.string() }),
	// Null while the branch tracks nothing that exists. `rewritten`: the
	// commits only the upstream has are ones this branch had before, as after
	// a rebase.
	upstream: z
		.object({
			name: z.string(),
			ahead: count,
			behind: count,
			rewritten: z.boolean(),
		})
		.nullable(),
	// The remote a branch without an upstream is published to.
	publishRemote: z.string().nullable(),
	defaultBranch: z.string(),
	// The default branch to update from, how many of its commits the branch
	// lacks, and how many of its own it has beyond it; null on the default
	// branch itself.
	base: z.object({ name: z.string(), behind: count, ahead: count }).nullable(),
	// When the remotes were last fetched, in epoch milliseconds.
	fetchedAt: count.nullable(),
	task: gitTask.nullable(),
});

export const updateMethod = z.enum(["merge", "rebase"]);

export const gitRun = z.discriminatedUnion("kind", [
	z.object({ kind: z.literal("fetch") }),
	// Publishes a branch that has no upstream. `force` overwrites the
	// upstream's commits, refused when it moved since it was last fetched and
	// on the default branch.
	z.object({ kind: z.literal("push"), force: z.boolean() }),
	// Fetches, then fast-forwards to the upstream or rebases onto it.
	z.object({
		kind: z.literal("pull"),
		method: z.enum(["fastForward", "rebase"]),
	}),
	// Merges the branch into the checked out one, or rebases that onto it.
	z.object({
		kind: z.literal("update"),
		method: updateMethod,
		branch: z.string().min(1),
	}),
	z.object({ kind: z.literal("continue") }),
	z.object({ kind: z.literal("skip") }),
	z.object({ kind: z.literal("abort") }),
	// Settles a conflicted file: with one side's version, or with the file as
	// it is, which is refused while it holds conflict markers.
	z.object({
		kind: z.literal("resolve"),
		path: z.string(),
		take: z.enum(["current", "incoming", "file"]),
	}),
	// Stashes the staged, unstaged and untracked changes.
	z.object({ kind: z.literal("stash"), message: z.string() }),
	// `drop` removes the stash once it applied without conflicts.
	z.object({
		kind: z.literal("stashApply"),
		stash: commitHash,
		drop: z.boolean(),
	}),
	z.object({ kind: z.literal("stashDrop"), stash: commitHash }),
]);

// `conflicts`: the command stopped on conflicts, which now wait.
export const gitRunResult = z.object({ conflicts: z.boolean() });

export const gitStash = z.object({
	hash: commitHash,
	// The branch it was made on, when git's message says.
	branch: z.string().nullable(),
	message: z.string(),
	// Epoch milliseconds.
	at: count,
});

// A file a commit or stash changes. Its two texts are `path` (or
// `originalPath`) in `parent` and `path` in `commit`. The counts are null for
// a binary file.
export const commitFile = z.object({
	path: z.string(),
	originalPath: z.string().optional(),
	status: gitChangeKind,
	added: count.nullable(),
	removed: count.nullable(),
	commit: commitHash,
	parent: commitHash.nullable(),
});

export const logScope = z.enum(["branch", "all"]);

export const logRef = z.object({
	kind: z.enum(["local", "remote", "tag"]),
	name: z.string(),
	// The checked out branch.
	head: z.boolean(),
});

export const logCommit = z.object({
	hash: commitHash,
	parents: z.array(commitHash),
	author: z.string(),
	// Epoch milliseconds.
	authoredAt: count,
	subject: z.string(),
	refs: z.array(logRef),
	// The checked out commit.
	head: z.boolean(),
	// `local`: on no remote. `remote`: on no local branch. `shared`: on
	// both, and everything in a repository without remotes.
	place: z.enum(["local", "remote", "shared"]),
});

export const gitLog = z.object({
	commits: z.array(logCommit),
	// There are older commits than these.
	more: z.boolean(),
});

export const commitDetails = z.object({
	// The message after its subject.
	body: z.string(),
	committer: z.string(),
	committedAt: count,
	// Against the first parent.
	files: z.array(commitFile),
	// Where the remote is, as git has it, and whether the commit is on one.
	remoteUrl: z.string().nullable(),
	pushed: z.boolean(),
});

export type GitOperationKind = z.infer<typeof gitOperationKind>;
export type GitOperation = z.infer<typeof gitOperation>;
export type GitTask = z.infer<typeof gitTask>;
export type RepoState = z.infer<typeof repoState>;
export type UpdateMethod = z.infer<typeof updateMethod>;
export type GitRun = z.infer<typeof gitRun>;
export type GitRunResult = z.infer<typeof gitRunResult>;
export type GitStash = z.infer<typeof gitStash>;
export type CommitFile = z.infer<typeof commitFile>;
export type LogScope = z.infer<typeof logScope>;
export type LogRef = z.infer<typeof logRef>;
export type LogCommit = z.infer<typeof logCommit>;
export type GitLog = z.infer<typeof gitLog>;
export type CommitDetails = z.infer<typeof commitDetails>;
