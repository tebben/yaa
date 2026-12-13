import {
	behaviourOf,
	innerStarts,
	type PluginStepType,
	type StepPosition,
	stepEdges,
	stepPorts,
	type WorkflowDefinition,
	type WorkflowStep,
	workflowStep,
} from "@yaa/contracts/workflow";

// The editor's changes to a workflow (docs/spec/10-workflows.md, The
// editor). Each takes the workflow and gives a new one; none checks more
// than the schema, as the problems list says the rest.

export type StepType = WorkflowStep["type"];
// The step types core has, each with settings of its own.
export type BuiltInType = Exclude<StepType, "plugin">;

// What the Add a step picker adds: a step of one of core's types, or of a
// plugin's, with the settings it starts with.
export type StepPick =
	| { type: BuiltInType }
	| { type: "plugin"; uses: string; with: Record<string, unknown> };

// One way out of a step: `next`, or a named port such as `rejected`.
export type Port = { step: string; port: string };

const ID = /^[A-Za-z][A-Za-z0-9_-]*$/;

export const isStepId = (id: string) => ID.test(id);

// A step of the plugin's type as the picker adds it: each required setting
// without a default starts with what fits its type.
export const pluginPick = (type: PluginStepType): StepPick => ({
	type: "plugin",
	uses: type.id,
	with: Object.fromEntries(
		Object.entries(type.settings)
			.filter(
				([, setting]) =>
					setting.default === undefined && setting.optional !== true,
			)
			.map(([key, setting]) => [
				key,
				setting.type === "number"
					? 0
					: setting.type === "boolean"
						? false
						: setting.type === "choice"
							? (setting.options?.[0] ?? "")
							: "",
			]),
	),
});

// An id for a new step of the type that no step has yet: `shell`,
// `shell-2`, and so on; a plugin step's from its type, `hello-shout`.
export const freeId = (definition: WorkflowDefinition, pick: StepPick) => {
	const base = (pick.type === "plugin" ? pick.uses : pick.type).replace(
		/\./g,
		"-",
	);
	if (definition.steps[base] === undefined) return base;
	for (let count = 2; ; count += 1) {
		const id = `${base}-${count}`;
		if (definition.steps[id] === undefined) return id;
	}
};

// The first input of one of the kinds, for settings that name an input.
const inputOf = (
	definition: WorkflowDefinition,
	kinds: readonly string[],
	fallback: string,
) =>
	Object.entries(definition.inputs).find(([, input]) =>
		kinds.includes(input.type),
	)?.[0] ?? fallback;

// Settings a new step starts with: what fits the schema, naming the
// workflow's inputs where a setting names one.
const startingSettings = (
	definition: WorkflowDefinition,
	type: BuiltInType,
): Record<string, unknown> => {
	const agent = inputOf(definition, ["agent"], "agent");
	switch (type) {
		case "worktree.create":
			return {
				from: inputOf(definition, ["issue", "change", "worktree"], "issue"),
			};
		case "agent.prompt":
			return { agent, prompt: "" };
		case "agent.review":
			return { agent };
		case "shell":
			return { command: "" };
		case "git":
			return { action: "commitAndPush" };
		case "change.create":
			return { title: "" };
		case "change.waitChecks":
			return {};
		case "ask":
		case "approve":
		case "notify":
			return { title: "" };
		case "issue.read":
			return {
				key: `{{ inputs.${inputOf(definition, ["issue"], "issue")}.key }}`,
			};
		case "issue.comment":
			return {
				key: `{{ inputs.${inputOf(definition, ["issue"], "issue")}.key }}`,
				body: "",
			};
		case "issue.move":
			return {
				key: `{{ inputs.${inputOf(definition, ["issue"], "issue")}.key }}`,
				to: "",
			};
		case "kb.search":
			return { query: "" };
		case "kb.ingest":
		case "kb.remember":
			return {
				title: "",
				...(type === "kb.ingest" ? { text: "" } : { body: "" }),
			};
		case "bot.answer":
			return {};
		case "message.reply":
			return { text: "" };
		case "workflow.run":
			return { workflow: definition.id };
		case "if":
			return { condition: { path: "steps", op: "truthy" } };
		case "http":
			return { url: "https://" };
		case "wait":
			return { minutes: 5 };
		case "switch":
			return { value: "", cases: ["yes"] };
		case "forEach":
			// The body's first step is picked in the settings.
			return { items: "steps", body: "body", limit: 10 };
		case "parallel":
			// Each branch's first step is connected from the step.
			return { branches: ["left", "right"] };
		case "repeat":
			// The body's first step is picked in the settings.
			return { body: "body", until: { path: "steps", op: "truthy" }, limit: 3 };
	}
};

// A new step of the type, as the schema reads it, defaults filled in.
export const newStep = (
	definition: WorkflowDefinition,
	pick: StepPick,
): WorkflowStep =>
	workflowStep.parse(
		pick.type === "plugin"
			? pick
			: { type: pick.type, with: startingSettings(definition, pick.type) },
	);

// The step a port leads to, if it leads anywhere.
export const targetOf = (step: WorkflowStep, port: string) =>
	stepEdges(step).find(([name]) => name === port)?.[1];

// The step with the port leading to `target`, or nowhere when null.
export const withPort = (
	step: WorkflowStep,
	port: string,
	target: string | null,
): WorkflowStep => {
	const ports = stepPorts(step);
	if (ports.length === 1) {
		const { next: _next, ...rest } = step;
		return target === null ? rest : { ...rest, next: target };
	}
	const next = Object.fromEntries(
		stepEdges(step).filter(([name]) => name !== port),
	);
	if (target !== null) next[port] = target;
	const { next: _next, ...rest } = step;
	return Object.keys(next).length === 0 ? rest : { ...rest, next };
};

// Every port of the step, set or not, in its type's order.
export const portsOf = (
	step: WorkflowStep,
): { port: string; target: string | undefined }[] =>
	stepPorts(step).map((port) => ({
		port,
		target: targetOf(step, port),
	}));

const replaceStep = (
	definition: WorkflowDefinition,
	id: string,
	step: WorkflowStep,
): WorkflowDefinition => ({
	...definition,
	steps: { ...definition.steps, [id]: step },
});

// The steps after `from`, through ports, loop bodies and branches.
const successors = (step: WorkflowStep) => [
	...stepEdges(step).map(([, target]) => target),
	...innerStarts(step),
];

// A loop with its body starting at `body`.
const withBody = (step: WorkflowStep, body: string): WorkflowStep => {
	if (step.type === "repeat") return { ...step, with: { ...step.with, body } };
	if (step.type === "forEach") return { ...step, with: { ...step.with, body } };
	return step;
};

// The step leads into its inside from its right: a loop into its body, a
// parallel step into each branch.
export const hasInside = (type: StepType) =>
	type === "repeat" || type === "forEach" || type === "parallel";

// Leads a loop's body to `target`, or adds it as a parallel step's branch.
export const setInside = (
	definition: WorkflowDefinition,
	id: string,
	target: string,
): WorkflowDefinition => {
	const step = definition.steps[id];
	if (step === undefined || target === "") {
		throw new Error("Pick the step it leads into");
	}
	switch (step.type) {
		case "repeat":
		case "forEach":
			return replaceStep(definition, id, withBody(step, target));
		case "parallel": {
			const { branches } = step.with;
			return replaceStep(definition, id, {
				...step,
				with: {
					...step.with,
					branches: branches.includes(target)
						? branches
						: [...branches, target],
				},
			});
		}
		default:
			throw new Error("Only loops and parallel steps lead into steps");
	}
};

// Whether `to` can be reached from `from`, so an edge back would loop.
export const reaches = (
	definition: WorkflowDefinition,
	from: string,
	to: string,
): boolean => {
	const seen = new Set<string>();
	const queue = [from];
	while (queue.length > 0) {
		const id = queue.shift() as string;
		if (id === to) return true;
		if (seen.has(id)) continue;
		seen.add(id);
		const step = definition.steps[id];
		if (step !== undefined) queue.push(...successors(step));
	}
	return false;
};

// Leads the port to `to`, or nowhere. A link back to a step before it is
// refused, as loops are repeat steps.
export const connect = (
	definition: WorkflowDefinition,
	from: Port,
	to: string | null,
): WorkflowDefinition => {
	const step = definition.steps[from.step];
	if (step === undefined) throw new Error(`There is no step ${from.step}`);
	if (to !== null && reaches(definition, to, from.step)) {
		throw new Error(
			"That would loop back to an earlier step; use a repeat step for a loop",
		);
	}
	return replaceStep(definition, from.step, withPort(step, from.port, to));
};

// Adds a step of the type after the port, between it and the step it led
// to, in the same stage; without a port, on its own, or as the start of an
// empty workflow.
export const addStep = (
	definition: WorkflowDefinition,
	pick: StepPick,
	after: Port | null,
): { definition: WorkflowDefinition; id: string } => {
	const id = freeId(definition, pick);
	const fresh = newStep(definition, pick);
	const before = after === null ? undefined : definition.steps[after.step];
	const old =
		before === undefined ? undefined : targetOf(before, after?.port ?? "");
	const linked =
		old === undefined
			? fresh
			: withPort(fresh, stepPorts(fresh)[0] ?? "next", old);
	// It joins the stage of the step it follows.
	const step =
		before?.stage === undefined ? linked : { ...linked, stage: before.stage };
	let next = replaceStep(definition, id, step);
	if (Object.keys(definition.steps).length === 0) next = { ...next, start: id };
	if (before !== undefined && after !== null) {
		next = replaceStep(next, after.step, withPort(before, after.port, id));
	}
	return { definition: next, id };
};

// Points every reference to `from` at `to`, or drops it when `to` is null;
// an Ask showing its output shows `shown`'s, or no step's.
const relink = (
	definition: WorkflowDefinition,
	from: string,
	to: string | null,
	shown: string | null,
): WorkflowDefinition => ({
	...definition,
	start:
		definition.start === from ? (to ?? definition.start) : definition.start,
	steps: Object.fromEntries(
		Object.entries(definition.steps).map(([id, step]) => {
			let changed = step;
			for (const [port, target] of stepEdges(step)) {
				if (target === from) changed = withPort(changed, port, to);
			}
			if (
				(changed.type === "repeat" || changed.type === "forEach") &&
				changed.with.body === from
			) {
				changed = withBody(changed, to ?? "body");
			}
			if (changed.type === "parallel" && changed.with.branches.includes(from)) {
				const branches = changed.with.branches.flatMap((branch) =>
					branch !== from ? [branch] : to === null ? [] : [to],
				);
				changed = { ...changed, with: { ...changed.with, branches } };
			}
			if (changed.type === "ask" || changed.type === "approve") {
				const show = changed.with.show.flatMap((one) =>
					typeof one === "object" && one.step === from
						? shown === null
							? []
							: [{ step: shown }]
						: [one],
				);
				changed = { ...changed, with: { ...changed.with, show } };
			}
			return [id, changed];
		}),
	),
});

// Removes the step. What led to it leads on to its next step when it had
// one way out; the start moves on the same way, or to the first step left.
export const removeStep = (
	definition: WorkflowDefinition,
	id: string,
): WorkflowDefinition => {
	const step = definition.steps[id];
	if (step === undefined) return definition;
	const edges = stepEdges(step);
	const onward = edges.length === 1 ? (edges[0]?.[1] ?? null) : null;
	const { [id]: _removed, ...rest } = relink(
		definition,
		id,
		onward,
		null,
	).steps;
	const start =
		definition.start === id
			? (onward ?? Object.keys(rest)[0] ?? definition.start)
			: definition.start;
	return { ...definition, start, steps: rest };
};

// Gives the step another id, and every reference to it with it. Templates
// that read its outputs are left for the problems list to name.
export const renameStep = (
	definition: WorkflowDefinition,
	from: string,
	to: string,
): WorkflowDefinition => {
	if (from === to) return definition;
	if (!isStepId(to)) {
		throw new Error("Use letters, digits, _ and -, starting with a letter");
	}
	if (definition.steps[to] !== undefined) {
		throw new Error(`There is a step ${to} already`);
	}
	const linked = relink(definition, from, to, to);
	return {
		...linked,
		steps: Object.fromEntries(
			Object.entries(linked.steps).map(([id, step]) => [
				id === from ? to : id,
				step,
			]),
		),
	};
};

// Keeps where the user dragged the step, or lets the layout place it.
export const placeStep = (
	definition: WorkflowDefinition,
	id: string,
	at: StepPosition | null,
): WorkflowDefinition => {
	const step = definition.steps[id];
	if (step === undefined) return definition;
	const { at: _at, ...rest } = step;
	return replaceStep(
		definition,
		id,
		at === null
			? rest
			: { ...rest, at: { x: Math.round(at.x), y: Math.round(at.y) } },
	);
};

// Every step back in the layout's hands.
export const tidy = (definition: WorkflowDefinition): WorkflowDefinition => ({
	...definition,
	steps: Object.fromEntries(
		Object.entries(definition.steps).map(([id, { at: _at, ...step }]) => [
			id,
			step,
		]),
	),
});

// A row of the outline: a step, or the port its nested steps hang off.
export type OutlineRow =
	| { kind: "step"; id: string; depth: number; number: number }
	| { kind: "port"; label: string; depth: number; from: string };

// The workflow as a list, in the order a run goes: after a step with more
// than one port, each port's steps nested under its name; a loop's body
// and a parallel step's branches nested under it. A step two ways reach is listed where it is first met;
// steps no way reaches come last.
export const outline = (definition: WorkflowDefinition): OutlineRow[] => {
	const rows: OutlineRow[] = [];
	const seen = new Set<string>();
	const walk = (first: string | undefined, depth: number) => {
		let id = first;
		while (id !== undefined && !seen.has(id)) {
			const step = definition.steps[id];
			if (step === undefined) return;
			seen.add(id);
			rows.push({ kind: "step", id, depth, number: seen.size });
			if (step.type === "parallel") {
				for (const branch of step.with.branches) {
					rows.push({
						kind: "port",
						label: "branch",
						depth: depth + 1,
						from: id,
					});
					walk(branch, depth + 1);
				}
			} else {
				for (const inner of innerStarts(step)) walk(inner, depth + 1);
			}
			const edges = stepEdges(step);
			if (stepPorts(step).length > 1) {
				for (const [port, target] of edges) {
					rows.push({ kind: "port", label: port, depth: depth + 1, from: id });
					walk(target, depth + 1);
				}
				return;
			}
			id = edges[0]?.[1];
		}
	};
	walk(definition.start, 0);
	for (const id of Object.keys(definition.steps)) walk(id, 0);
	return rows;
};

// What a drafted change does to the steps, for the user to keep or drop.
export const graphChange = (
	before: WorkflowDefinition,
	after: WorkflowDefinition,
) => {
	const behaviour = (step: WorkflowStep) => {
		const { at: _at, ...rest } = step;
		return JSON.stringify(rest);
	};
	const added = Object.keys(after.steps).filter(
		(id) => before.steps[id] === undefined,
	);
	const removed = Object.keys(before.steps).filter(
		(id) => after.steps[id] === undefined,
	);
	const changed = Object.entries(after.steps)
		.filter(([id, step]) => {
			const old = before.steps[id];
			return old !== undefined && behaviour(old) !== behaviour(step);
		})
		.map(([id]) => id);
	const rest = (definition: WorkflowDefinition) =>
		behaviourOf({ ...definition, steps: {} });
	return {
		added,
		removed,
		changed,
		// Inputs, stages, triggers or the name changed.
		workflow: rest(before) !== rest(after),
	};
};

export type GraphChange = ReturnType<typeof graphChange>;
