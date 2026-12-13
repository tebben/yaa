import type { CoreProtocol } from "@yaa/contracts/core-protocol";
import type { Handlers } from "@yaa/contracts/server";
import type { workflowRequests } from "@yaa/contracts/workflow-run";
import type { Triggers } from "./triggers.ts";
import type { Workflows } from "./workflows.ts";

const done = {};

export const createWorkflowRequests = (
	workflows: Workflows,
	triggers: Triggers,
): Pick<Handlers<CoreProtocol>, keyof typeof workflowRequests> => ({
	"workflows.list": async ({ project }) => ({
		workflows: await workflows.list(project),
	}),
	"workflows.templates": () => ({ templates: workflows.templates() }),
	"workflows.addTemplate": async ({ template, scope, project }) => ({
		file: await workflows.addTemplate(template, scope, project),
	}),
	"workflows.keepDraft": async ({ project, workflow }) => {
		await workflows.keepDraft(project, workflow);
		return done;
	},
	"workflows.runs": ({ project }) => ({ runs: workflows.runs(project) }),
	"workflows.run": ({ run }) => ({ run: workflows.run(run) }),
	"workflows.start": async (params) => ({ run: await workflows.start(params) }),
	"workflows.triggers": ({ project }) => triggers.state(project),
	"workflows.arm": async (params) => {
		await triggers.arm(params);
		return done;
	},
	"workflows.answer": ({ run, step, values, approved, note }) => {
		workflows.answer(run, step, values, approved, note);
		return done;
	},
	"workflows.act": ({ run, action, from }) => {
		workflows.act(run, action, from);
		return done;
	},
});
