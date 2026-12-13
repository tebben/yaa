import type { CoreProtocol } from "@yaa/contracts/core-protocol";
import type { projectRequests } from "@yaa/contracts/project-protocol";
import type { Handlers } from "@yaa/contracts/server";
import type { AgentSessions } from "../agents/agent-sessions.ts";
import type { GeneratedText } from "../generate/generated-text.ts";
import type { StateTracker } from "../state/state-tracker.ts";
import type { Projects } from "./projects.ts";
import type { Worktrees } from "./worktrees.ts";

type Options = {
	agents: AgentSessions;
	projects: Projects;
	worktrees: Worktrees;
	states: StateTracker;
	generate: Pick<GeneratedText, "worktreeName">;
};

export const createProjectRequests = ({
	agents,
	projects,
	worktrees,
	states,
	generate,
}: Options): Pick<Handlers<CoreProtocol>, keyof typeof projectRequests> => ({
	"projects.list": () => ({ projects: projects.list() }),
	"projects.add": ({ path }) => projects.add(path),
	"projects.sshHosts": async () => ({ hosts: await projects.sshHosts() }),
	"projects.addSsh": ({ host, path }) => projects.addSsh(host, path),
	"projects.reconnect": ({ id }) => projects.reconnect(id),
	"projects.forwardPort": ({ id, port }) => projects.forwardPort(id, port),
	"projects.closeForward": async ({ id, port }) => {
		await projects.closeForward(id, port);
		return {};
	},
	"projects.remove": ({ id }) => {
		projects.remove(id);
		return {};
	},
	"projects.branches": async ({ id }) => ({
		branches: await worktrees.branches(id),
	}),
	"worktrees.generateName": async ({ project, issue, hint }) => ({
		name: await generate.worktreeName(project, issue, hint),
	}),
	"worktrees.create": (params) => worktrees.create(params),
	"worktrees.createFromRef": (params) => worktrees.createFromRef(params),
	"worktrees.status": ({ id }) => worktrees.status(id),
	"worktrees.archive": async ({ id }) => {
		await worktrees.archive(id);
		return {};
	},
	"worktrees.deleteCheck": ({ id }) => worktrees.deleteCheck(id),
	"worktrees.delete": ({ id, force }) => worktrees.delete(id, force),
	"worktrees.restore": ({ id }) => worktrees.restore(id),
	"worktrees.setPermissionMode": async ({ id, mode }) => {
		worktrees.setPermissionMode(id, mode);
		await agents.permissionModeChanged(id);
		return {};
	},
	"worktrees.states": () => ({
		states: states.states(),
		details: states.details(),
		runs: states.runs(),
	}),
	"worktrees.setDone": ({ id, done }) => {
		states.append({
			type: "worktree.done.set",
			worktree: id,
			done,
			reason: "",
		});
		return {};
	},
	"worktrees.clearError": ({ id }) => {
		states.append({
			type: "worktree.error.dismissed",
			worktree: id,
		});
		return {};
	},
	"worktrees.markRead": ({ id }) => {
		states.append({
			type: "worktree.unread.dismissed",
			worktree: id,
		});
		return {};
	},
});
