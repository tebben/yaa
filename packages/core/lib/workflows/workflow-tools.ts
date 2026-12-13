import { STEP_PORTS, workflowDefinition } from "@yaa/contracts/workflow";
import * as z from "zod";
import { type ToolPart, text } from "../agent-tools/yaa-tools.ts";
import { checkDefinition } from "./validate.ts";
import type { Workflows } from "./workflows.ts";

const INSTRUCTIONS =
	"The workflow_ tools write, check and start yaa workflows: JSON files of steps in the project's .yaa/workflows folder. Read workflow_schema before writing one, check it with workflow_validate, and save it with workflow_draft; the user keeps a draft or drops it. Start one with workflow_run when the user asks for it. When a workflow step asks for an output, hand it over with workflow_output before the turn ends.";

const GUIDE = `A workflow is one JSON object: id (the file's name), name, description, inputs, stages, start (the first step's id) and steps by id.
Each step has type, title, stage (a stage id), with (its settings) and next: a step id, or an object from port to step id (approve: approved, rejected; if: true, false). A step without next ends its chain: the run ends, or a repeat's body ends its round.
The graph has no cycles: loop with a repeat step (with.body, the first step of the loop; with.until, a condition; with.limit).
Settings are templates over the run context: {{ inputs.<name> }}, {{ steps.<id>.<output> }}, {{ worktree.branch }}, with quote(x) for text from outside (issues, CI logs), json(x), default(x, "fallback") and join(list, ", ").
Triggers start a run besides a person, once the user arms the workflow in a project: {"type": "schedule", "at": "09:00", "days": ["mon"]}, {"type": "interval", "minutes": 60}, or {"type": "event", "event": "worktree.created", "when": {"path": "event.issue", "op": "truthy"}}; events: worktree.created, change.opened, checks.finished, issue.assigned, kb.document.ingested, kb.source.synced. Templates read the trigger as {{ trigger.kind }} and {{ trigger.event.<field> }}.
Conditions compare paths: {"path": "steps.check.ok", "op": "truthy"}; ops eq, ne, gt, gte, lt, lte, contains (with value), truthy, falsy; and all, any, not.
Ports by step type: ${Object.entries(STEP_PORTS)
	.map(([type, ports]) => `${type}: ${ports.join(", ")}`)
	.join("; ")}.`;

// The workflow tools of the `yaa` MCP server (docs/spec/10-workflows.md,
// Agents writing workflows).
export const workflowTools = (
	workflows: Workflows,
	project: (worktree: string) => string,
): ToolPart => ({
	instructions: INSTRUCTIONS,
	register(server, { worktree, sessionId }) {
		server.registerTool(
			"workflow_schema",
			{
				description: "How a workflow file is written, with its JSON schema.",
				inputSchema: z.object({}),
				annotations: { readOnlyHint: true },
			},
			async () =>
				text(
					`${GUIDE}\n\nJSON schema:\n${JSON.stringify(z.toJSONSchema(workflowDefinition, { io: "input" }))}`,
				),
		);
		server.registerTool(
			"workflow_validate",
			{
				description: "Checks a workflow and lists its problems by step.",
				inputSchema: z.object({ workflow: z.record(z.string(), z.unknown()) }),
				annotations: { readOnlyHint: true },
			},
			async ({ workflow }) => {
				const { problems } = checkDefinition(workflow);
				return text(
					problems.length === 0
						? "The workflow is valid."
						: problems.map(({ message }) => `- ${message}`).join("\n"),
				);
			},
		);
		server.registerTool(
			"workflow_draft",
			{
				description:
					"Saves a valid workflow as a draft in the project's .yaa/workflows folder, which the user keeps or drops. A draft with the id of an existing workflow is a change to it.",
				inputSchema: z.object({ workflow: z.record(z.string(), z.unknown()) }),
			},
			async ({ workflow }) => {
				const { definition, problems } = checkDefinition(workflow);
				if (definition === null || problems.length > 0) {
					throw new Error(problems.map(({ message }) => message).join("; "));
				}
				const file = await workflows.draft(
					project(worktree),
					definition.id,
					workflow,
				);
				return text(
					`Saved the draft at ${file}. The user keeps it from the Workflows section.`,
				);
			},
		);
		server.registerTool(
			"workflow_runs",
			{
				description:
					"The project's recent workflow runs, with their state and errors.",
				inputSchema: z.object({}),
				annotations: { readOnlyHint: true },
			},
			async () => {
				const runs = workflows.runs(project(worktree)).slice(0, 20);
				return text(
					runs.length === 0
						? "No runs yet."
						: runs
								.map(
									(run) =>
										`- ${run.workflow.name} (${run.subject.key ?? run.subject.title}): ${run.state}${run.current === null ? "" : ` at ${run.current}`}${run.error === null ? "" : `: ${run.error}`}`,
								)
								.join("\n"),
				);
			},
		);
		server.registerTool(
			"workflow_run",
			{
				description:
					"Starts a workflow of the project by its id. Give inputs as text: an issue key, a change request's number, a worktree id (this worktree when left out), or the text or choice. Agents take the workflow's defaults. The run asks the user before it pushes.",
				inputSchema: z.object({
					workflow: z.string().min(1),
					inputs: z.record(z.string(), z.string()).optional(),
				}),
			},
			async ({ workflow, inputs }) => {
				const { run, queued } = await workflows.startByAgent({
					worktree,
					workflow,
					inputs: inputs ?? {},
				});
				return text(
					`Started run ${run}${queued ? " (queued)" : ""}. Follow it with workflow_runs.`,
				);
			},
		);
		server.registerTool(
			"workflow_output",
			{
				description:
					"Hands the output a workflow step asked for to the run. Call it once, before the turn ends, with the fields the prompt names.",
				inputSchema: z.object({ output: z.record(z.string(), z.unknown()) }),
			},
			async ({ output }) => text(workflows.output(sessionId, output)),
		);
	},
});
