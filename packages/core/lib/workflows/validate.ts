import {
	STEP_PORTS,
	stepEdges,
	type WorkflowDefinition,
	type WorkflowStep,
	workflowDefinition,
} from "@yaa/contracts/workflow";
import { conditionPaths } from "./condition.ts";
import { templatePaths } from "./template.ts";
import { unfilled } from "./trigger-match.ts";

export type WorkflowProblem = { step: string | null; message: string };

// Where the step leads: its ports, and a repeat's body.
const successors = (step: WorkflowStep) => [
	...stepEdges(step).map(([, target]) => target),
	...(step.type === "repeat" ? [step.with.body] : []),
];

// What each step type hands to later steps, for paths `steps.<id>.<name>`;
// null where any name may follow, such as a shell step's parsed JSON.
const outputsOf = (step: WorkflowStep): readonly string[] | null => {
	switch (step.type) {
		case "worktree.create":
			return ["id", "path", "branch", "created"];
		case "agent.prompt":
			return ["text", ...Object.keys(step.with.output ?? {})];
		case "agent.review":
			return ["must", "could", "verdict"];
		case "shell":
			return step.with.output === "json" ? null : ["exitCode", "ok", "output"];
		case "git":
			return ["commit", "pushed"];
		case "change.create":
			return ["number", "url"];
		case "change.waitChecks":
			return ["passed", "failed", "log"];
		case "ask":
			return step.with.fields.map(({ id }) => id);
		case "approve":
			return ["approved", "note", ...step.with.fields.map(({ id }) => id)];
		case "repeat":
			return ["rounds"];
		case "issue.read":
			return [
				"key",
				"title",
				"description",
				"state",
				"url",
				"labels",
				"assignee",
				"comments",
			];
		case "issue.comment":
			return ["url"];
		case "issue.move":
			return ["state"];
		case "kb.search":
			return ["text", "found"];
		case "kb.ingest":
			return ["document"];
		case "kb.remember":
			return ["fact"];
		case "workflow.run":
			return ["run", "state"];
		case "notify":
		case "if":
			return [];
	}
};

const templatesOf = (step: WorkflowStep): string[] => {
	switch (step.type) {
		case "agent.prompt":
			return [step.with.prompt];
		case "agent.review":
			return step.with.focus === undefined ? [] : [step.with.focus];
		case "shell":
			return [step.with.command];
		case "git":
			return step.with.message === undefined ? [] : [step.with.message];
		case "change.create":
			return [
				step.with.title,
				step.with.description,
				...(typeof step.with.draft === "string" ? [step.with.draft] : []),
			];
		case "ask":
		case "approve":
			return [
				step.with.title,
				...(step.with.body === undefined ? [] : [step.with.body]),
				...step.with.fields.flatMap(({ default: value }) =>
					value === undefined ? [] : [value],
				),
			];
		case "notify":
			return [step.with.title, step.with.body];
		case "issue.read":
			return [step.with.key];
		case "issue.comment":
			return [step.with.key, step.with.body];
		case "issue.move":
			return [step.with.key, step.with.to];
		case "kb.search":
			return [step.with.query];
		case "kb.ingest":
			return [step.with.title, step.with.text];
		case "kb.remember":
			return [step.with.title, step.with.body];
		case "workflow.run":
			return Object.values(step.with.inputs);
		default:
			return [];
	}
};

const ROOTS = ["inputs", "steps", "run", "worktree", "trigger"];

const pathProblem = (
	definition: WorkflowDefinition,
	path: string,
): string | undefined => {
	const [root, name, field] = path.split(".");
	if (root === undefined || !ROOTS.includes(root)) {
		return `${path} starts with none of ${ROOTS.join(", ")}`;
	}
	if (root === "inputs") {
		if (name === undefined || definition.inputs[name] === undefined) {
			return `${path} reads an input the workflow does not declare`;
		}
	}
	if (root === "steps") {
		const step = name === undefined ? undefined : definition.steps[name];
		if (step === undefined) return `${path} reads a step that is not there`;
		const outputs = outputsOf(step);
		if (field !== undefined && outputs !== null && !outputs.includes(field)) {
			return `${path}: step ${name} has no output ${field} (it has ${outputs.join(", ") || "none"})`;
		}
	}
	return undefined;
};

const stepProblems = (
	definition: WorkflowDefinition,
	id: string,
	step: WorkflowStep,
): string[] => {
	const problems: string[] = [];
	const ports = STEP_PORTS[step.type];
	if (typeof step.next === "object") {
		for (const port of Object.keys(step.next)) {
			if (!ports.includes(port)) {
				problems.push(
					`${step.type} has no port ${port} (it has ${ports.join(", ")})`,
				);
			}
		}
	}
	for (const target of successors(step)) {
		if (definition.steps[target] === undefined) {
			problems.push(`leads to ${target}, which is not a step`);
		}
	}
	if (
		step.stage !== undefined &&
		!definition.stages.some(({ id: stage }) => stage === step.stage)
	) {
		problems.push(
			`is in stage ${step.stage}, which the workflow does not declare`,
		);
	}
	if (step.type === "agent.prompt" || step.type === "agent.review") {
		if (definition.inputs[step.with.agent]?.type !== "agent") {
			problems.push(
				`uses agent ${step.with.agent}, which is not an agent input with a permission mode`,
			);
		}
	}
	if (step.type === "worktree.create") {
		const input = definition.inputs[step.with.from];
		if (
			input === undefined ||
			!["issue", "change", "worktree"].includes(input.type)
		) {
			problems.push(
				`makes its worktree from ${step.with.from}, which is not an issue, change or worktree input`,
			);
		}
	}
	const paths = [
		...templatesOf(step).flatMap((text) => {
			const found = templatePaths(text);
			if ("problem" in found) {
				problems.push(found.problem);
				return [];
			}
			return found.paths;
		}),
		...(step.type === "if" ? conditionPaths(step.with.condition) : []),
		...(step.type === "repeat" ? conditionPaths(step.with.until) : []),
	];
	for (const path of paths) {
		const problem = pathProblem(definition, path);
		if (problem !== undefined) problems.push(problem);
	}
	return problems.map((problem) => `Step ${id} ${problem}`);
};

// What keeps a trigger from starting a run: an input it cannot fill, or a
// `when` that reads something other than the event.
const triggerProblems = (definition: WorkflowDefinition): WorkflowProblem[] =>
	definition.triggers.flatMap((trigger, index) => {
		const which =
			trigger.type === "event"
				? `Trigger ${index + 1} (${trigger.event})`
				: `Trigger ${index + 1} (${trigger.type})`;
		const problems: string[] = [];
		for (const input of Object.values(definition.inputs)) {
			if (unfilled(trigger, input.type)) {
				problems.push(`cannot fill the ${input.type} input ${input.title}`);
			}
			if (
				(input.type === "text" || input.type === "choice") &&
				input.default === undefined
			) {
				problems.push(`needs a default for ${input.title}`);
			}
		}
		if (trigger.type === "event" && trigger.when !== undefined) {
			for (const path of conditionPaths(trigger.when)) {
				if (path !== "event" && !path.startsWith("event.")) {
					problems.push(`reads ${path}; its condition reads only event`);
				}
			}
		}
		return problems.map((problem) => ({
			step: null,
			message: `${which} ${problem}`,
		}));
	});

const graphProblems = (definition: WorkflowDefinition): WorkflowProblem[] => {
	const problems: WorkflowProblem[] = [];
	if (definition.steps[definition.start] === undefined) {
		return [
			{
				step: null,
				message: `The start step ${definition.start} is not a step`,
			},
		];
	}
	// Depth first from the start: a step met again on the way is a cycle.
	const state = new Map<string, "visiting" | "done">();
	const visit = (id: string) => {
		const seen = state.get(id);
		if (seen === "done") return;
		if (seen === "visiting") {
			problems.push({
				step: id,
				message: `Step ${id} is part of a cycle: loop with a repeat step instead`,
			});
			return;
		}
		state.set(id, "visiting");
		const step = definition.steps[id];
		for (const target of step === undefined ? [] : successors(step)) {
			if (definition.steps[target] !== undefined) visit(target);
		}
		state.set(id, "done");
	};
	visit(definition.start);
	for (const id of Object.keys(definition.steps)) {
		if (!state.has(id)) {
			problems.push({
				step: id,
				message: `Step ${id} is never reached from ${definition.start}`,
			});
		}
	}
	return problems;
};

// What keeps a definition from running: an unknown step type or a setting
// that does not parse, an unreachable step, a cycle, a template path that
// does not resolve, an agent step without an agent input.
export const checkDefinition = (
	data: unknown,
):
	| { definition: WorkflowDefinition; problems: WorkflowProblem[] }
	| { definition: null; problems: WorkflowProblem[] } => {
	const parsed = workflowDefinition.safeParse(data);
	if (!parsed.success) {
		return {
			definition: null,
			problems: parsed.error.issues.map((issue) => {
				const [first, second] = issue.path;
				return {
					step: first === "steps" && typeof second === "string" ? second : null,
					message: `${issue.path.join(".") || "The file"}: ${issue.message}`,
				};
			}),
		};
	}
	const definition = parsed.data;
	return {
		definition,
		problems: [
			...graphProblems(definition),
			...triggerProblems(definition),
			...Object.entries(definition.steps).flatMap(([id, step]) =>
				stepProblems(definition, id, step).map((message) => ({
					step: id,
					message,
				})),
			),
		],
	};
};
