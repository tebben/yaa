import type {
	WorkflowDefinition,
	WorkflowScope,
} from "@yaa/contracts/workflow";
import type { WorkflowRun } from "@yaa/contracts/workflow-run";
import type { WorktreeState } from "@yaa/contracts/worktree-state";
import type { RunCore } from "./run-state.ts";

export type RunMeta = {
	id: string;
	project: string;
	workflow: string;
	scope: WorkflowScope;
	definition: WorkflowDefinition;
};

// What the run is about: its issue or change request, else its worktree's
// branch, else the message it answers, else the workflow.
const subjectOf = (run: RunCore, definition: WorkflowDefinition) => {
	for (const value of Object.values(run.values)) {
		if (typeof value !== "object" || value === null) continue;
		if ("key" in value && typeof value.key === "string") {
			const title =
				"title" in value && typeof value.title === "string" ? value.title : "";
			return { key: value.key, title };
		}
		if ("number" in value && typeof value.number === "number") {
			const title =
				"title" in value && typeof value.title === "string" ? value.title : "";
			return { key: `#${value.number}`, title };
		}
	}
	const worktree = Object.values(run.values).find(
		(value) =>
			typeof value === "object" &&
			value !== null &&
			"kind" in value &&
			value.kind === "worktree",
	);
	if (
		typeof worktree === "object" &&
		worktree !== null &&
		"branch" in worktree &&
		typeof worktree.branch === "string"
	) {
		return { key: null, title: worktree.branch };
	}
	if (
		run.trigger.kind === "event" &&
		run.trigger.event.type === "message.received"
	) {
		const { author, subject, text } = run.trigger.event;
		return { key: null, title: `${author}: ${subject ?? text.split("\n")[0]}` };
	}
	return { key: null, title: definition.name };
};

// The step the run is at, or the last one it ran, for its stage.
const atStep = (run: RunCore) =>
	run.current ?? run.timeline.at(-1)?.step ?? null;

// The round of the innermost loop, as "2/3".
const roundOf = (run: RunCore, definition: WorkflowDefinition) => {
	const loop = run.loops.at(-1);
	if (loop === undefined) return null;
	const step = definition.steps[loop.step];
	if (step?.type === "repeat") return `${loop.round}/${step.with.limit}`;
	return step?.type === "forEach" ? `${loop.round}` : null;
};

// The run as views see it.
export const runView = (
	meta: RunMeta,
	run: RunCore,
	definitionChanged: boolean,
): WorkflowRun => {
	const { definition } = meta;
	const at = atStep(run);
	const stageId = at === null ? undefined : definition.steps[at]?.stage;
	const created = run.timeline.findLast(
		(one) => one.type === "change.create" && one.output !== null,
	)?.output;
	const number = created?.["number"];
	const url = created?.["url"];
	return {
		id: meta.id,
		workflow: { id: meta.workflow, name: definition.name, scope: meta.scope },
		project: meta.project,
		worktree: run.worktree,
		subject: subjectOf(run, definition),
		state: run.state,
		waiting: run.waiting,
		trigger: run.trigger,
		guard: run.guard,
		current: run.current,
		stage: definition.stages.find(({ id }) => id === stageId) ?? null,
		stages: definition.stages,
		round: roundOf(run, definition),
		error: run.error,
		pauseRequested: run.pauseRequested,
		steps: run.timeline,
		chats: run.chats,
		startedAt: run.startedAt,
		endedAt: run.endedAt,
		definition,
		definitionChanged,
		change:
			typeof number === "number" && typeof url === "string"
				? { number, url }
				: null,
	};
};

const REASONS = {
	ask: "",
	interrupted: "Interrupted when yaa closed",
	paused: "Paused",
	takenOver: "Taken over",
	checks: "Waiting for checks",
	run: "",
	time: "Waiting",
	event: "Waiting for an event",
	retry: "Retrying",
} as const;

// What a run makes of its worktree's state (docs/spec/10-workflows.md, Runs),
// and the label the left menu shows beside it; none once it ended.
export const worktreeRunState = (
	run: WorkflowRun,
): { state: WorktreeState; reason: string; label: string } | null => {
	const label = [run.stage?.title ?? run.workflow.name, run.round]
		.filter((part) => part !== null)
		.join(" ");
	switch (run.state) {
		case "queued":
			return { state: "idle", reason: "Queued", label };
		case "running":
			return { state: "running", reason: run.steps.at(-1)?.title ?? "", label };
		case "waiting": {
			const waiting = run.waiting;
			if (waiting === null) return { state: "attention", reason: "", label };
			// Waits on time or the outside world leave the worktree idle.
			if (
				waiting.reason === "checks" ||
				waiting.reason === "time" ||
				waiting.reason === "event"
			) {
				return { state: "idle", reason: REASONS[waiting.reason], label };
			}
			if (waiting.reason === "retry") {
				return { state: "running", reason: REASONS.retry, label };
			}
			// The child run says what goes on in the worktree.
			if (waiting.reason === "run") {
				return {
					state: "running",
					reason: run.steps.at(-1)?.title ?? "",
					label,
				};
			}
			return {
				state: "attention",
				reason:
					waiting.reason === "ask"
						? (waiting.ask?.title ?? "")
						: REASONS[waiting.reason],
				label,
			};
		}
		case "failed":
			return { state: "error", reason: run.error ?? "", label };
		case "succeeded":
		case "cancelled":
			return null;
	}
};
