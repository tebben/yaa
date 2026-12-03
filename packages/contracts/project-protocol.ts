// Projects and worktrees: part of the core protocol.
import * as z from "zod";
import { issueRef } from "./issue-tracker.ts";
import { permissionMode } from "./permission-modes.ts";
import {
	addProjectResult,
	branchStatus,
	createWorktreeResult,
	finishAction,
	finishCheck,
	project,
} from "./projects.ts";
import { worktreeState } from "./worktree-state.ts";

// The state of each worktree by its id; one that is not listed is idle.
const worktreeStates = z.object({
	states: z.record(z.string(), worktreeState),
});

export const projectRequests = {
	// The project list in the order projects were added;
	// `projects.changed` carries it again after each change.
	"projects.list": {
		params: z.object({}),
		result: z.object({ projects: z.array(project) }),
	},
	// Adds the repository holding the folder, by its main checkout. A
	// leading ~ is the home folder.
	"projects.add": {
		params: z.object({ path: z.string() }),
		result: addProjectResult,
	},
	// Takes the project off the list; its folder stays as it is.
	"projects.remove": {
		params: z.object({ id: z.string() }),
		result: z.object({}),
	},
	// The project's local branches, then its remote ones as
	// `<remote>/<branch>`, each in name order.
	"projects.branches": {
		params: z.object({ id: z.string() }),
		result: z.object({ branches: z.array(z.string()) }),
	},
	// Creates a worktree from `base`. With `branch`, creates that exact branch
	// without running the naming template; otherwise `text` goes through the
	// naming strategy into a new branch, and when empty the worktree checks
	// out `base` itself, a remote branch as a local one that tracks it.
	// A name for a new worktree from a description, by the model in
	// settings, to type into the name step; a ticket id at the start of the
	// description stays in front.
	"worktrees.generateName": {
		params: z.object({ description: z.string().min(1) }),
		result: z.object({ name: z.string() }),
	},
	// `issue` is the one the worktree is started from, which core keeps with it.
	"worktrees.create": {
		params: z.object({
			project: z.string(),
			text: z.string(),
			base: z.string(),
			branch: z.string().exactOptional(),
			issue: issueRef.exactOptional(),
		}),
		result: createWorktreeResult,
	},
	// Fetches `ref` of origin, such as `pull/12/head`, into a new local
	// branch and creates a worktree on it.
	"worktrees.createFromRef": {
		params: z.object({
			project: z.string(),
			branch: z.string().min(1),
			ref: z.string().min(1),
		}),
		result: createWorktreeResult,
	},
	"worktrees.status": {
		params: z.object({ id: z.string() }),
		result: branchStatus,
	},
	// What finishing would lose, for the warnings before it.
	"worktrees.finishCheck": {
		params: z.object({ id: z.string() }),
		result: finishCheck,
	},
	// `force` removes a folder with uncommitted changes and deletes a
	// branch with unpushed commits. Once the folder is gone the worktree
	// is off the list, even when deleting a branch then fails.
	"worktrees.finish": {
		params: z.object({
			id: z.string(),
			action: finishAction,
			force: z.boolean(),
		}),
		result: z.object({ problem: z.string().optional() }),
	},
	// Puts a settled worktree back in use; refused when its folder is gone.
	"worktrees.reopen": {
		params: z.object({ id: z.string() }),
		result: z.object({ problem: z.string().optional() }),
	},
	// Sets how far the worktree's agents go without asking, for the agents
	// running now and those that start later. Without a mode the worktree
	// follows the default again.
	"worktrees.setPermissionMode": {
		params: z.object({ id: z.string(), mode: permissionMode.exactOptional() }),
		result: z.object({}),
	},
	// The states derived from core's events; `worktrees.statesChanged`
	// carries them again after each change.
	"worktrees.states": { params: z.object({}), result: worktreeStates },
	// Marks a worktree done, ready to finish, or takes the mark off.
	"worktrees.setDone": {
		params: z.object({ id: z.string(), done: z.boolean() }),
		result: z.object({}),
	},
};

export const projectEvents = {
	"projects.changed": z.object({ projects: z.array(project) }),
	"worktrees.statesChanged": worktreeStates,
};
