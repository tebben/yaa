import {
	PORTS_BY_TYPE,
	type WorkflowCatalog,
	workflowDefinition,
} from "@yaa/contracts/workflow";
import * as z from "zod";

// How a workflow file is written, for an agent's `workflow_schema` and the
// workflow model's drafts (docs/spec/10-workflows.md).
const GUIDE = `A workflow is one JSON object: id (the file's name), name, description, inputs, stages, start (the first step's id) and steps by id.
Each step has type, title, stage (a stage id), with (its settings), at (its {x, y} on the editor's canvas, optional) and next: a step id, or an object from port to step id (approve: approved, rejected; if: true, false). A step without next ends its chain: the run ends, or a repeat's body ends its round.
The graph has no cycles: loop with a repeat step (with.body, the first step of the loop; with.until, a condition; with.limit) or a forEach step (with.items, a path to a list; with.body; with.limit); the body reads {{ loops.<id>.item }}, {{ loops.<id>.index }} and {{ loops.<id>.round }}.
Flow: if (with.condition; ports true, false), switch (with.value, a template; with.cases; a port per case and default), parallel (with.branches, 2 to 8 first steps; each branch runs at once in the same worktree and ends where its chain ends; next is the join, run once all succeeded), wait (with.minutes, or with.event and with.when; ports next and timeout after with.timeoutMinutes).
An ask or approve step shows beside its form with.show: "changes", "chat", {"step": "<id>"} for a step's output. It may have with.timeout {minutes, port}: unanswered, it goes on with the fields' defaults. Ask fields: text, longText, choice (options), yesNo, number, date, issue, worktree, file.
Any step but agent, git and change request steps may retry when it fails: "retry": {"attempts": 3, "backoffSeconds": 30}. The http step (method, url, headers, body, allowFailure, timeoutSeconds) outputs status, ok and body (parsed JSON when it is JSON).
Settings are templates over the run context: {{ inputs.<name> }}, {{ steps.<id>.<output> }}, {{ worktree.branch }}, with quote(x) for text from outside (issues, CI logs), json(x), default(x, "fallback") and join(list, ", ").
Triggers start a run besides a person, once the user arms the workflow in a project: {"type": "schedule", "at": "09:00", "days": ["mon"]}, {"type": "interval", "minutes": 60}, or {"type": "event", "event": "worktree.created", "when": {"path": "event.issue", "op": "truthy"}}; events: worktree.created, change.opened, checks.finished, issue.assigned, kb.document.ingested, kb.source.synced. Templates read the trigger as {{ trigger.kind }} and {{ trigger.event.<field> }}.
Conditions compare paths: {"path": "steps.check.ok", "op": "truthy"}; ops eq, ne, gt, gte, lt, lte, contains (with value), truthy, falsy; and all, any, not.
Ports by step type: ${Object.entries(PORTS_BY_TYPE)
	.map(([type, ports]) => `${type}: ${ports.join(", ")}`)
	.join("; ")}.`;

// The step types, events and views the loaded plugins add.
const pluginPart = ({ steps, events, views }: WorkflowCatalog) => {
	if (steps.length + events.length + views.length === 0) return "";
	const lines = [
		'Plugins add step types, used as {"type": "plugin", "uses": "<id>", "with": {<settings>}}; each has one port, next, and a step after it branches on its outputs:',
		...steps.map(
			({ id, title, description, settings, outputs }) =>
				`- ${id} (${title}${description === "" ? "" : `: ${description}`}); settings: ${
					Object.entries(settings)
						.map(
							([key, setting]) =>
								`${key} (${setting.type}${setting.options === undefined ? "" : `: ${setting.options.join(", ")}`}${setting.default === undefined && setting.optional !== true ? "" : ", optional"})`,
						)
						.join(", ") || "none"
				}; outputs: ${Object.keys(outputs).join(", ") || "none"}`,
		),
		...(events.length === 0
			? []
			: [
					`Plugin events, for triggers and wait steps, read as {{ trigger.event.data.<field> }}: ${events
						.map(({ name, title }) => `${name} (${title})`)
						.join(", ")}.`,
				]),
		...(views.length === 0
			? []
			: [
					`Plugin views an ask or approve step can show with {"view": "<id>", "step": "<step id>"}: ${views
						.map(({ id, title }) => `${id} (${title})`)
						.join(", ")}.`,
				]),
	];
	return `\n${lines.join("\n")}`;
};

export const workflowGuide = (catalog: WorkflowCatalog) =>
	`${GUIDE}${pluginPart(catalog)}\n\nJSON schema:\n${JSON.stringify(z.toJSONSchema(workflowDefinition, { io: "input" }))}`;
