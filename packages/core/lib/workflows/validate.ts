import { appEventType } from "@yaa/contracts/app-events";
import {
	innerStarts,
	pluginStepSettings,
	stepEdges,
	stepPorts,
	type WorkflowCatalog,
	type WorkflowDefinition,
	type WorkflowStep,
	workflowDefinition,
} from "@yaa/contracts/workflow";
import { conditionPaths } from "./condition.ts";
import { templatePaths } from "./template.ts";
import { unfilled } from "./trigger-match.ts";

export type WorkflowProblem = { step: string | null; message: string };

// Where the step leads: its ports, a loop's body and a parallel step's
// branches.
const successors = (step: WorkflowStep) => [
	...stepEdges(step).map(([, target]) => target),
	...innerStarts(step),
];

// Steps that change the worktree or talk to an agent: running them again by
// themselves could do the work twice.
const NO_RETRY = new Set<WorkflowStep["type"]>([
	"agent.prompt",
	"agent.review",
	"git",
	"change.create",
	"change.waitChecks",
]);

// The plugin step type the step uses, if a loaded plugin contributes it.
const pluginType = (catalog: WorkflowCatalog, step: WorkflowStep) =>
	step.type === "plugin"
		? catalog.steps.find(({ id }) => id === step.uses)
		: undefined;

// What each step type hands to later steps, for paths `steps.<id>.<name>`;
// null where any name may follow, such as a shell step's parsed JSON.
const outputsOf = (
	catalog: WorkflowCatalog,
	step: WorkflowStep,
): readonly string[] | null => {
	switch (step.type) {
		case "plugin": {
			const type = pluginType(catalog, step);
			return type === undefined ? null : Object.keys(type.outputs);
		}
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
			return ["timedOut", ...step.with.fields.map(({ id }) => id)];
		case "approve":
			return [
				"approved",
				"note",
				"timedOut",
				...step.with.fields.map(({ id }) => id),
			];
		case "repeat":
			return ["rounds"];
		case "forEach":
			return ["count"];
		case "parallel":
			return ["branches"];
		case "switch":
			return ["value"];
		case "wait":
			return ["event"];
		case "http":
			return ["status", "ok", "body"];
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
		case "bot.answer":
			return ["text", "found"];
		case "message.reply":
			return ["message", "sent"];
		case "workflow.run":
			return ["run", "state"];
		case "notify":
		case "if":
			return [];
	}
};

const templatesOf = (step: WorkflowStep): string[] => {
	switch (step.type) {
		case "plugin":
			return Object.values(step.with).filter(
				(value): value is string => typeof value === "string",
			);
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
		case "bot.answer":
			return [step.with.instructions];
		case "message.reply":
			return [step.with.text];
		case "workflow.run":
			return Object.values(step.with.inputs);
		case "http":
			return [
				step.with.url,
				...Object.values(step.with.headers),
				...(step.with.body === undefined ? [] : [step.with.body]),
			];
		case "switch":
			return [step.with.value];
		default:
			return [];
	}
};

const ROOTS = ["inputs", "steps", "run", "worktree", "trigger", "loops"];
const LOOP_FIELDS = { repeat: ["round"], forEach: ["item", "index", "round"] };

const pathProblem = (
	catalog: WorkflowCatalog,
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
	if (root === "loops") {
		const step = name === undefined ? undefined : definition.steps[name];
		if (step?.type !== "repeat" && step?.type !== "forEach") {
			return `${path} reads a loop that is not a repeat or forEach step`;
		}
		const fields = LOOP_FIELDS[step.type];
		if (field !== undefined && !fields.includes(field)) {
			return `${path}: loop ${name} has no ${field} (it has ${fields.join(", ")})`;
		}
	}
	if (root === "steps") {
		const step = name === undefined ? undefined : definition.steps[name];
		if (step === undefined) return `${path} reads a step that is not there`;
		const outputs = outputsOf(catalog, step);
		if (field !== undefined && outputs !== null && !outputs.includes(field)) {
			return `${path}: step ${name} has no output ${field} (it has ${outputs.join(", ") || "none"})`;
		}
	}
	return undefined;
};

// Whether a trigger or wait step can hear the event: one of core's, or one
// a loaded plugin declares.
const knownEvent = (catalog: WorkflowCatalog, name: string) =>
	appEventType.safeParse(name).success ||
	catalog.events.some((event) => event.name === name);

// Settings that parse but do not go together.
const settingProblems = (
	catalog: WorkflowCatalog,
	definition: WorkflowDefinition,
	step: WorkflowStep,
): string[] => {
	const problems: string[] = [];
	if (step.type === "plugin") {
		const type = pluginType(catalog, step);
		if (type === undefined) {
			problems.push(`uses ${step.uses}, which no loaded plugin contributes`);
		} else {
			const parsed = pluginStepSettings(type).safeParse(step.with);
			if (!parsed.success) {
				problems.push(
					...parsed.error.issues.map(
						({ path, message }) =>
							`setting ${path.join(".") || "with"}: ${message}`,
					),
				);
			}
		}
	}
	if (
		step.type === "wait" &&
		step.with.event !== undefined &&
		!knownEvent(catalog, step.with.event)
	) {
		problems.push(
			`waits for ${step.with.event}, which neither core nor a loaded plugin publishes`,
		);
	}
	if (step.type === "ask" || step.type === "approve") {
		for (const shown of step.with.show) {
			if (typeof shown !== "object") continue;
			if (definition.steps[shown.step] === undefined) {
				problems.push(`shows step ${shown.step}, which is not a step`);
			}
			if (
				"view" in shown &&
				!catalog.views.some(({ id }) => id === shown.view)
			) {
				problems.push(
					`shows the view ${shown.view}, which no loaded plugin contributes`,
				);
			}
		}
	}
	if (step.retry !== undefined && NO_RETRY.has(step.type)) {
		problems.push(
			`retries, which ${step.type} steps cannot: run it again from the run page instead`,
		);
	}
	if (step.type === "wait") {
		const { minutes, event, when } = step.with;
		if ((minutes === undefined) === (event === undefined)) {
			problems.push("waits for minutes or for an event: set one of the two");
		}
		if (when !== undefined && event === undefined) {
			problems.push("has a when but waits for no event");
		}
	}
	if (
		(step.type === "ask" || step.type === "approve") &&
		step.with.timeout !== undefined &&
		!stepPorts(step).includes(step.with.timeout.port)
	) {
		problems.push(
			`goes on through ${step.with.timeout.port} on timeout, which is not one of its ports (${stepPorts(step).join(", ")})`,
		);
	}
	if (step.type === "switch") {
		const { cases } = step.with;
		if (new Set(cases).size !== cases.length) problems.push("repeats a case");
		if (cases.includes("default")) {
			problems.push("names a case default, the port for every other value");
		}
	}
	if (
		step.type === "parallel" &&
		new Set(step.with.branches).size !== step.with.branches.length
	) {
		problems.push("starts a branch twice");
	}
	return problems;
};

const stepProblems = (
	catalog: WorkflowCatalog,
	definition: WorkflowDefinition,
	id: string,
	step: WorkflowStep,
): string[] => {
	const problems: string[] = [...settingProblems(catalog, definition, step)];
	const ports = stepPorts(step);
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
		...(step.type === "forEach" ? [step.with.items] : []),
		// A wait's condition reads the event besides the run.
		...(step.type === "wait" && step.with.when !== undefined
			? conditionPaths(step.with.when).filter(
					(path) => path !== "event" && !path.startsWith("event."),
				)
			: []),
	];
	for (const path of paths) {
		const problem = pathProblem(catalog, definition, path);
		if (problem !== undefined) problems.push(problem);
	}
	return problems.map((problem) => `Step ${id} ${problem}`);
};

// What keeps a trigger from starting a run: an input it cannot fill, or a
// `when` that reads something other than the event.
const triggerProblems = (
	catalog: WorkflowCatalog,
	definition: WorkflowDefinition,
): WorkflowProblem[] =>
	definition.triggers.flatMap((trigger, index) => {
		const which =
			trigger.type === "event"
				? `Trigger ${index + 1} (${trigger.event})`
				: `Trigger ${index + 1} (${trigger.type})`;
		const problems: string[] = [];
		if (trigger.type === "event" && !knownEvent(catalog, trigger.event)) {
			problems.push(
				"listens for an event that neither core nor a loaded plugin publishes",
			);
		}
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
// does not resolve, an agent step without an agent input; a plugin step
// type, event or view no loaded plugin contributes.
export const checkDefinition = (
	data: unknown,
	catalog: WorkflowCatalog,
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
			...triggerProblems(catalog, definition),
			...Object.entries(definition.steps).flatMap(([id, step]) =>
				stepProblems(catalog, definition, id, step).map((message) => ({
					step: id,
					message,
				})),
			),
		],
	};
};
