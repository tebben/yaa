import type { AppEvent, AppEventType } from "@yaa/contracts/app-events";
import type {
	WorkflowDefinition,
	WorkflowInputType,
	WorkflowTrigger,
} from "@yaa/contracts/workflow";
import type { InputValue } from "@yaa/contracts/workflow-run";
import { holds } from "./condition.ts";

// The inputs each event fills besides the project
// (docs/spec/10-workflows.md, Triggers).
export const EVENT_FILLS: Record<
	AppEventType,
	readonly ("issue" | "change" | "worktree")[]
> = {
	"worktree.created": ["worktree", "issue"],
	"change.opened": ["worktree", "change", "issue"],
	"checks.finished": ["worktree", "change", "issue"],
	"issue.assigned": ["issue"],
	"kb.document.ingested": [],
	"kb.source.synced": [],
};

// Whether the trigger cannot fill an input of the type: it fills the
// project, agents, text and choices from their defaults, and what its
// event names.
export const unfilled = (
	trigger: WorkflowTrigger,
	type: WorkflowInputType,
): boolean => {
	if (type !== "issue" && type !== "change" && type !== "worktree") {
		return false;
	}
	return trigger.type === "event"
		? !EVENT_FILLS[trigger.event].includes(type)
		: true;
};

// Whether the event starts a run of the trigger: its type, and its `when`
// over `{ event }`.
export const triggerMatches = (
	trigger: WorkflowTrigger,
	event: AppEvent,
): boolean =>
	trigger.type === "event" &&
	trigger.event === event.type &&
	(trigger.when === undefined || holds(trigger.when, { event }));

// The inputs a triggered run starts with: the project, and the issue,
// change request or worktree its event names. Agents, text and choices
// take their defaults as the run starts.
export const triggeredInputs = (
	definition: WorkflowDefinition,
	project: string,
	event: AppEvent | null,
): { inputs: Record<string, InputValue> } | { problem: string } => {
	const inputs: Record<string, InputValue> = {};
	for (const [name, input] of Object.entries(definition.inputs)) {
		switch (input.type) {
			case "project":
				inputs[name] = { kind: "project", id: project };
				break;
			case "worktree":
				if (event === null || !("worktree" in event)) {
					return { problem: `Nothing fills ${input.title}` };
				}
				inputs[name] = { kind: "worktree", id: event.worktree };
				break;
			case "change":
				if (event === null || !("number" in event)) {
					return { problem: `Nothing fills ${input.title}` };
				}
				inputs[name] = { kind: "change", number: event.number };
				break;
			case "issue":
				if (event === null || !("issue" in event) || event.issue === null) {
					return { problem: `The event has no issue for ${input.title}` };
				}
				inputs[name] = { kind: "issue", ...event.issue };
				break;
			default:
				break;
		}
	}
	return { inputs };
};
