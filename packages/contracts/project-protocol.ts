// Projects and worktrees: part of the core protocol.
import * as z from "zod";
import { issueRef } from "./issue-tracker.ts";
import { permissionMode } from "./permission-modes.ts";
import {
	addProjectResult,
	adoptWorktreeResult,
	branchStatus,
	createWorktreeResult,
	deleteCheck,
	foundWorktree,
	project,
	refWorktreeResult,
} from "./projects.ts";
import { runLabel, stateDetail, worktreeState } from "./worktree-state.ts";

// The state of each worktree by its id, and when it began and why; one that
// is not listed is idle.
// `runs` has the label of each worktree's run.
const worktreeStates = z.object({
	states: z.record(z.string(), worktreeState),
	details: z.record(z.string(), stateDetail),
	runs: z.record(z.string(), runLabel),
});

export const projectRequests = {
	// The project list in the order projects were added;
	// `projects.changed` carries it again after each change.
	"projects.list": {
		params: z.object({}),
		result: z.object({ projects: z.array(project) }),
	},
	// Adds the repository holding the folder, by its main checkout. A
	// leading ~ is the home folder. A folder in another checkout of the
	// repository lists that checkout as a worktree too, and one of a project
	// in the list adds only that.
	"projects.add": {
		params: z.object({ path: z.string() }),
		result: addProjectResult,
	},
	// The hosts the user's SSH configuration names, in its order.
	"projects.sshHosts": {
		params: z.object({}),
		result: z.object({ hosts: z.array(z.string()) }),
	},
	// Adds the repository holding a folder of an SSH host, as ssh is given
	// the host: a name from its configuration, or `user@host`. A leading ~
	// is the home folder there. Fails with ssh's or git's reason.
	"projects.addSsh": {
		params: z.object({ host: z.string(), path: z.string() }),
		result: addProjectResult,
	},
	// Connects to an SSH project's host again; the problem when it fails.
	"projects.reconnect": {
		params: z.object({ id: z.string() }),
		result: z.object({ problem: z.string().exactOptional() }),
	},
	// Forwards a port of this machine to the same port of an SSH project's
	// host, until it is closed or the connection ends; the problem when it
	// cannot, such as a port in use here.
	"projects.forwardPort": {
		params: z.object({ id: z.string(), port: z.int().min(1).max(65535) }),
		result: z.object({ problem: z.string().exactOptional() }),
	},
	"projects.closeForward": {
		params: z.object({ id: z.string(), port: z.int() }),
		result: z.object({}),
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
	// A branch name generated for a worktree started from an issue, using the
	// project's branch naming settings (and optional overrides of the global
	// model and prompt).
	"worktrees.generateName": {
		params: z.object({
			project: z.string(),
			issue: z.object({
				key: z.string(),
				title: z.string(),
				description: z.string(),
			}),
			hint: z.string().exactOptional(),
		}),
		result: z.object({ name: z.string() }),
	},
	// Creates a worktree from `base`. With `branch`, creates that new branch
	// without tracking `base`; empty, checks out `base` itself, a remote branch
	// as a local one that tracks it. `issue` is kept with the worktree.
	"worktrees.create": {
		params: z.object({
			project: z.string(),
			branch: z.string(),
			base: z.string(),
			issue: issueRef.exactOptional(),
		}),
		result: createWorktreeResult,
	},
	// The worktree of a change request's branch whose head is `ref` of
	// origin, such as `pull/12/head`: the one git has the branch checked out
	// in, listed if yaa did not yet, or a new one with the branch fetched or
	// fast-forwarded. Never a detached checkout.
	"worktrees.forRef": {
		params: z.object({
			project: z.string(),
			branch: z.string().min(1),
			ref: z.string().min(1),
		}),
		result: refWorktreeResult,
	},
	// The checkouts git has of the project that yaa does not list.
	"worktrees.found": {
		params: z.object({ project: z.string() }),
		result: z.object({ worktrees: z.array(foundWorktree) }),
	},
	// Lists the checkout holding the folder, made outside yaa, as a worktree
	// of the project; a listed one is given back. A leading ~ is the home
	// folder.
	"worktrees.adopt": {
		params: z.object({ project: z.string(), path: z.string() }),
		result: adoptWorktreeResult,
	},
	"worktrees.status": {
		params: z.object({ id: z.string() }),
		result: branchStatus,
	},
	// Stops what runs in the worktree and keeps everything else.
	"worktrees.archive": {
		params: z.object({ id: z.string() }),
		result: z.object({}),
	},
	// What deleting would lose, for the warnings before it.
	"worktrees.deleteCheck": {
		params: z.object({ id: z.string() }),
		result: deleteCheck,
	},
	// Removes the folder and deletes the local branch, and the branch's
	// upstream once its request is merged. `force` removes a folder with
	// uncommitted changes and deletes a branch with unpushed commits. Once
	// the folder is gone the worktree is off the list, even when deleting a
	// branch then fails.
	"worktrees.delete": {
		params: z.object({ id: z.string(), force: z.boolean() }),
		result: z.object({ problem: z.string().optional() }),
	},
	// Puts an archived worktree back in use; refused when its folder is gone.
	"worktrees.restore": {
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
	// Marks a worktree done, or takes the mark off.
	"worktrees.setDone": {
		params: z.object({ id: z.string(), done: z.boolean() }),
		result: z.object({}),
	},
	// Dismisses a worktree's error state, returning errored chats and failed
	// steps to idle.
	"worktrees.clearError": {
		params: z.object({ id: z.string() }),
		result: z.object({}),
	},
	// Marks a worktree's unread replies read without opening its chat.
	"worktrees.markRead": {
		params: z.object({ id: z.string() }),
		result: z.object({}),
	},
};

export const projectEvents = {
	"projects.changed": z.object({ projects: z.array(project) }),
	"worktrees.statesChanged": worktreeStates,
};
