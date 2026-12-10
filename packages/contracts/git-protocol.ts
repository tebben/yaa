// What a view asks core about its worktree's git. Part of the core protocol.
import * as z from "zod";
import { annotationSource } from "./annotations.ts";
import {
	commitDetails,
	commitFile,
	gitLog,
	gitRun,
	gitRunResult,
	gitStash,
	gitTask,
	logScope,
	repoState,
} from "./git.ts";
import {
	branchChanges,
	commitHash,
	fileContent,
	gitAction,
	gitChange,
	gitFiles,
	gitRevision,
	gitSection,
	ignoredFiles,
	lastChange,
} from "./worktree-files.ts";

const inWorktree = { worktree: z.string() };
const done = z.object({});

export const gitRequests = {
	"git.files": { params: z.object(inWorktree), result: gitFiles },
	"git.ignored": {
		params: z.object(inWorktree),
		result: z.object({ paths: z.array(z.string()) }),
	},
	// Every ignored file, those near the top first; `truncated` when there are
	// more than were returned.
	"git.ignoredFiles": {
		params: z.object(inWorktree),
		result: ignoredFiles,
	},
	"git.lastChange": {
		params: z.object({ ...inWorktree, path: z.string() }),
		result: z.object({ change: lastChange }),
	},
	"git.changes": {
		params: z.object(inWorktree),
		result: z.object({ changes: z.array(gitChange) }),
	},
	"git.read": {
		params: z.object({
			...inWorktree,
			path: z.string(),
			source: gitRevision,
		}),
		result: fileContent,
	},
	"git.change": {
		params: z.object({
			...inWorktree,
			action: gitAction,
			section: gitSection,
			paths: z.array(z.string()).min(1),
		}),
		result: done,
	},
	"git.commit": {
		params: z.object({ ...inWorktree, message: z.string().min(1) }),
		result: done,
	},
	// A commit message from the staged changes, or from all of them when
	// nothing is staged, by the model in settings; takes seconds. `hint` is
	// what the user typed already.
	"git.generateMessage": {
		params: z.object({ ...inWorktree, hint: z.string() }),
		result: z.object({ message: z.string() }),
	},
	// The subjects of the branch's commits that `target` lacks, oldest first.
	// What the branch changed since it left `target`, the project's default
	// branch when left out (docs/spec/06-git-review-pr.md).
	"git.branchChanges": {
		params: z.object({ ...inWorktree, target: z.string().min(1).optional() }),
		result: branchChanges,
	},
	"git.branchSubjects": {
		params: z.object({ ...inWorktree, target: z.string().min(1) }),
		result: z.object({ subjects: z.array(z.string()) }),
	},
	// The title and description of a change request from the branch's commits
	// and its diff against `target`, by the model in settings, following
	// `hint`, what is typed already; takes seconds.
	"git.generateRequest": {
		params: z.object({
			...inWorktree,
			target: z.string().min(1),
			hint: z.string(),
		}),
		result: z.object({ title: z.string(), description: z.string() }),
	},
	"git.state": { params: z.object(inWorktree), result: repoState },
	// Runs until git is done, which for a push can take minutes; `git.task`
	// events carry the output meanwhile.
	"git.run": {
		params: z.object({ ...inWorktree, run: gitRun }),
		result: gitRunResult,
	},
	// Ends the worktree's running fetch, push or pull.
	"git.cancel": { params: z.object(inWorktree), result: done },
	"git.branches": {
		params: z.object(inWorktree),
		result: z.object({
			local: z.array(z.string()),
			remote: z.array(z.string()),
		}),
	},
	// The repository's stashes, which all its worktrees share, latest first.
	"git.stashes": {
		params: z.object(inWorktree),
		result: z.object({ stashes: z.array(gitStash) }),
	},
	"git.stashFiles": {
		params: z.object({ ...inWorktree, stash: commitHash }),
		result: z.object({ files: z.array(commitFile) }),
	},
	"git.log": {
		params: z.object({
			...inWorktree,
			scope: logScope,
			limit: z.number().int().positive(),
		}),
		result: gitLog,
	},
	"git.details": {
		params: z.object({ ...inWorktree, commit: commitHash }),
		result: commitDetails,
	},
	// The commit a file's lines can be linked at on the host: the one its
	// `source` shows, when that text is the commit's and a remote branch has
	// the commit, with that remote's name; null when there is none, such as for
	// a changed or unpushed file (docs/spec/04-connectors.md, New issue).
	"git.pushedCommit": {
		params: z.object({
			...inWorktree,
			path: z.string(),
			source: annotationSource,
		}),
		result: z.object({
			at: z.object({ commit: commitHash, remote: z.string() }).nullable(),
		}),
	},
};

export const gitEvents = {
	// The worktree's running fetch, push or pull, as it starts, prints and
	// ends.
	"git.task": z.object({ ...inWorktree, task: gitTask.nullable() }),
};
