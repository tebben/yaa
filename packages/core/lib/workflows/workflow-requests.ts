import type { CoreProtocol } from "@yaa/contracts/core-protocol";
import type { Handlers } from "@yaa/contracts/server";
import type { workflowRequests } from "@yaa/contracts/workflow-run";
import type { GeneratedText } from "../generate/generated-text.ts";
import type { Triggers } from "./triggers.ts";
import { draftChange } from "./workflow-draft.ts";
import type { Workflows } from "./workflows.ts";

const done = {};

export const createWorkflowRequests = (
	workflows: Workflows,
	triggers: Triggers,
	generate: Pick<GeneratedText, "workflowChange">,
): Pick<Handlers<CoreProtocol>, keyof typeof workflowRequests> => ({
	"workflows.list": async ({ project }) => ({
		workflows: await workflows.list(project),
	}),
	"workflows.templates": async () => ({
		templates: await workflows.templates(),
	}),
	"workflows.catalog": () => workflows.catalog(),
	"workflows.setOff": async ({ project, workflow, off }) => {
		workflows.setOff(project, workflow, off);
		if (off) {
			await triggers.arm({
				project,
				scope: "app",
				workflow,
				armed: false,
				pushWithoutAsking: false,
			});
		}
		return done;
	},
	"workflows.addTemplate": async ({ template, scope, project }) => ({
		file: await workflows.addTemplate(template, scope, project),
	}),
	"workflows.save": async (params) => ({ file: await workflows.save(params) }),
	"workflows.check": ({ definition }) => ({
		problems: workflows.check(definition).problems,
	}),
	"workflows.generate": async ({ definition, request }) => ({
		definition: await draftChange(
			(facts) => generate.workflowChange(facts),
			workflows.catalog(),
			definition,
			request,
		),
	}),
	"workflows.testRun": async (params) => ({
		run: await workflows.testRun(params),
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
	"workflows.editStep": ({ run, step, definition }) => {
		workflows.editStep(run, step, definition);
		return done;
	},
	"workflows.usage": ({ run }) => workflows.usage(run),
});
