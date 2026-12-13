import { STEP_PORTS, workflowDefinition } from "@yaa/contracts/workflow";
import * as z from "zod";

// How a workflow file is written, for an agent's `workflow_schema` and the
// workflow model's drafts (docs/spec/10-workflows.md).
const GUIDE = `A workflow is one JSON object: id (the file's name), name, description, inputs, stages, start (the first step's id) and steps by id.
Each step has type, title, stage (a stage id), with (its settings), at (its {x, y} on the editor's canvas, optional) and next: a step id, or an object from port to step id (approve: approved, rejected; if: true, false). A step without next ends its chain: the run ends, or a repeat's body ends its round.
The graph has no cycles: loop with a repeat step (with.body, the first step of the loop; with.until, a condition; with.limit).
Settings are templates over the run context: {{ inputs.<name> }}, {{ steps.<id>.<output> }}, {{ worktree.branch }}, with quote(x) for text from outside (issues, CI logs), json(x), default(x, "fallback") and join(list, ", ").
Triggers start a run besides a person, once the user arms the workflow in a project: {"type": "schedule", "at": "09:00", "days": ["mon"]}, {"type": "interval", "minutes": 60}, or {"type": "event", "event": "worktree.created", "when": {"path": "event.issue", "op": "truthy"}}; events: worktree.created, change.opened, checks.finished, issue.assigned, kb.document.ingested, kb.source.synced. Templates read the trigger as {{ trigger.kind }} and {{ trigger.event.<field> }}.
Conditions compare paths: {"path": "steps.check.ok", "op": "truthy"}; ops eq, ne, gt, gte, lt, lte, contains (with value), truthy, falsy; and all, any, not.
Ports by step type: ${Object.entries(STEP_PORTS)
	.map(([type, ports]) => `${type}: ${ports.join(", ")}`)
	.join("; ")}.`;

export const workflowGuide = () =>
	`${GUIDE}\n\nJSON schema:\n${JSON.stringify(z.toJSONSchema(workflowDefinition, { io: "input" }))}`;
