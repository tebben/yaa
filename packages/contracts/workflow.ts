import * as z from "zod";
import { eventName, pluginEventName } from "./app-events.ts";
import { permissionMode } from "./permission-modes.ts";

// A workflow file (docs/spec/10-workflows.md, Definition): inputs, stages
// and steps, each step naming the next by its ports. The graph has no cycles;
// loops are `repeat` steps with a limit.

const name = z
	.string()
	.regex(
		/^[A-Za-z][A-Za-z0-9_-]*$/,
		"Use letters, digits, `_` and `-`, starting with a letter",
	);

// Text that may hold `{{ ... }}` templates over the run context.
const template = z.string();

export const workflowInputType = z.enum([
	"issue",
	"change",
	"worktree",
	"project",
	"agent",
	"text",
	"choice",
]);

// Which agent a workflow's agent steps use. The permission mode is never
// left to a default.
export const agentChoice = z.strictObject({
	provider: z.string().min(1),
	model: z.string().min(1).optional(),
	effort: z.string().min(1).optional(),
	permissionMode,
});

export const workflowInput = z.discriminatedUnion("type", [
	z.strictObject({
		type: z.enum(["issue", "change", "worktree", "project"]),
		title: z.string().min(1),
	}),
	z.strictObject({
		type: z.literal("agent"),
		title: z.string().min(1),
		default: agentChoice,
	}),
	z.strictObject({
		type: z.literal("text"),
		title: z.string().min(1),
		default: z.string().optional(),
	}),
	z.strictObject({
		type: z.literal("choice"),
		title: z.string().min(1),
		options: z.array(z.string().min(1)).min(1),
		default: z.string().optional(),
	}),
]);

// A condition compares a path of the run context; it is not code.
export type Condition =
	| {
			path: string;
			op: "eq" | "ne" | "gt" | "gte" | "lt" | "lte" | "contains";
			value: string | number | boolean;
	  }
	| { path: string; op: "truthy" | "falsy" }
	| { all: Condition[] }
	| { any: Condition[] }
	| { not: Condition };

export const condition: z.ZodType<Condition> = z.lazy(() =>
	z.union([
		z.strictObject({
			path: z.string().min(1),
			op: z.enum(["eq", "ne", "gt", "gte", "lt", "lte", "contains"]),
			value: z.union([z.string(), z.number(), z.boolean()]),
		}),
		z.strictObject({
			path: z.string().min(1),
			op: z.enum(["truthy", "falsy"]),
		}),
		z.strictObject({ all: z.array(condition).min(1) }),
		z.strictObject({ any: z.array(condition).min(1) }),
		z.strictObject({ not: condition }),
	]),
);

// What an agent step asks the agent to hand back through `workflow_output`.
export const outputField = z.strictObject({
	type: z.enum(["string", "number", "boolean", "list"]),
	description: z.string().optional(),
	// For a string, the values it may take.
	enum: z.array(z.string().min(1)).min(1).optional(),
	optional: z.boolean().optional(),
});

export const askField = z.strictObject({
	id: name,
	// A number, a date (YYYY-MM-DD), an issue key, one of the project's
	// worktrees by branch, or a file's path in the worktree (W4) besides
	// text, long text, a choice and yes or no.
	type: z.enum([
		"text",
		"longText",
		"choice",
		"yesNo",
		"number",
		"date",
		"issue",
		"worktree",
		"file",
	]),
	label: z.string().min(1),
	default: template.optional(),
	options: z.array(z.string().min(1)).min(1).optional(),
});

// A plugin's step view, `<plugin>.<view>`, as its manifest's
// `workflowViews` declares it.
const viewId = z
	.string()
	.regex(
		/^[a-z][a-z0-9-]*\.[A-Za-z][A-Za-z0-9.-]*$/,
		"Expected <plugin>.<view>",
	);

// What an Ask shows beside its form: the worktree's changes, the run's chat,
// a step's output, or a plugin's view of a step's output (W5).
export const askShow = z.union([
	z.literal("changes"),
	z.literal("chat"),
	z.strictObject({ step: name }),
	z.strictObject({ view: viewId, step: name }),
]);

const askSettings = {
	title: template,
	body: template.optional(),
	fields: z.array(askField).default([]),
	show: z.array(askShow).default([]),
	// Unanswered for this long, the run goes on through `port` with the
	// fields' defaults.
	timeout: z
		.strictObject({
			minutes: z.number().positive().max(43_200),
			port: z.string().min(1),
		})
		.optional(),
};

// The next step: one for a step with one way out, or one per port.
const next = z.union([name, z.record(z.string(), name)]).optional();

// Where the user dragged the step on the editor's canvas; laid out with the
// rest without one.
const position = z.strictObject({ x: z.number(), y: z.number() });

// What every step has besides its settings.
const common = {
	title: z.string().min(1).optional(),
	stage: name.optional(),
	next,
	at: position.optional(),
	// Runs the step again when it fails, after a pause; never for agent,
	// git and change request steps.
	retry: z
		.strictObject({
			attempts: z.number().int().min(1).max(5),
			backoffSeconds: z.number().int().min(1).max(3600).default(30),
		})
		.optional(),
};

const step = <T extends string, S extends z.ZodRawShape>(
	type: T,
	settings: S,
) =>
	z.strictObject({
		type: z.literal(type),
		with: z.strictObject(settings),
		...common,
	});

// A plugin's step type, `<plugin>.<step>`, as its manifest's
// `workflowSteps` declares it.
export const pluginStepId = z
	.string()
	.regex(
		/^[a-z][a-z0-9-]*\.[A-Za-z][A-Za-z0-9.-]*$/,
		"Expected <plugin>.<step>",
	);

// A setting of a plugin's step type: text settings are templates, rendered
// before the plugin gets them.
export const pluginStepSetting = z
	.strictObject({
		type: z.enum(["text", "longText", "number", "boolean", "choice"]),
		label: z.string().min(1),
		description: z.string().optional(),
		// A choice's options.
		options: z.array(z.string().min(1)).min(1).optional(),
		default: z.union([z.string(), z.number(), z.boolean()]).optional(),
		optional: z.boolean().optional(),
	})
	.superRefine((setting, context) => {
		const issue = (path: string, message: string) =>
			context.addIssue({ code: "custom", path: [path], message });
		if ((setting.type === "choice") !== (setting.options !== undefined)) {
			issue("options", "A choice has options, and only a choice");
		}
		const { default: given } = setting;
		if (given === undefined) return;
		const expected =
			setting.type === "number"
				? "number"
				: setting.type === "boolean"
					? "boolean"
					: "string";
		if (typeof given !== expected) issue("default", `Expected a ${expected}`);
		if (
			setting.type === "choice" &&
			typeof given === "string" &&
			!setting.options?.includes(given)
		) {
			issue("default", "Expected one of the options");
		}
	});

// An event a plugin publishes on the app's event bus, which triggers and
// wait steps can listen for.
export const pluginWorkflowEvent = z.strictObject({
	name: pluginEventName,
	title: z.string().min(1),
	description: z.string().default(""),
});

// A view a plugin draws of a step's output, on an Ask or on the run page.
export const pluginWorkflowView = z.strictObject({
	id: viewId,
	title: z.string().min(1),
});

// A step type a plugin contributes (docs/spec/10-workflows.md, Plugins): its
// settings, what it hands to later steps, and the view that shows its
// output on the run page. It has one way out, `next`; a step after it
// branches on its output.
export const pluginStepType = z.strictObject({
	id: pluginStepId,
	title: z.string().min(1),
	description: z.string().default(""),
	settings: z.record(name, pluginStepSetting).default({}),
	outputs: z.record(name, outputField).default({}),
	view: viewId.optional(),
});

// A step of a plugin's step type, which the plugin host runs; `with` is
// checked against the settings the plugin declares.
const pluginStep = z.strictObject({
	type: z.literal("plugin"),
	uses: pluginStepId,
	with: z.record(name, z.unknown()).default({}),
	...common,
});

export const workflowStep = z.discriminatedUnion("type", [
	pluginStep,
	// A worktree from the named input: an issue's branch, a change request's
	// branch, or the worktree itself.
	step("worktree.create", { from: name }),
	step("agent.prompt", {
		agent: name,
		prompt: template,
		chat: z.enum(["run", "new"]).default("run"),
		output: z.record(name, outputField).optional(),
	}),
	step("agent.review", { agent: name, focus: template.optional() }),
	step("shell", {
		command: template,
		output: z.enum(["text", "json"]).default("text"),
		allowFailure: z.boolean().default(false),
		timeoutMinutes: z.number().positive().max(240).default(30),
	}),
	step("git", {
		action: z.enum(["commit", "push", "commitAndPush"]),
		message: template.optional(),
	}),
	step("change.create", {
		title: template,
		description: template.default(""),
		draft: z.union([z.boolean(), template]).default(false),
	}),
	step("change.waitChecks", {
		timeoutMinutes: z.number().positive().max(1440).default(120),
	}),
	step("ask", askSettings),
	step("approve", askSettings),
	step("notify", { title: template, body: template.default("") }),
	// The tracker issue `key` names (`#12`, `PROJ-7`, or a template over an
	// issue input): read it, comment on it, or move it to a status.
	step("issue.read", { key: template }),
	step("issue.comment", { key: template, body: template }),
	step("issue.move", { key: template, to: template }),
	// The project's knowledge: what the project may read, its own space, and
	// facts proposed for review.
	step("kb.search", {
		query: template,
		limit: z.number().int().min(1).max(20).default(5),
	}),
	step("kb.ingest", { title: template, text: template }),
	step("kb.remember", { title: template, body: template }),
	// A bot's run (docs/spec/16-knowledge-base.md, Bots): an answer to the
	// message that started it, from the bot's model and the spaces it reads,
	// and the reply in its thread. The reply waits for the user's approval
	// while the bot reads more than its scratch space.
	step("bot.answer", { instructions: template.default("") }),
	step("message.reply", { text: template }),
	// Another workflow as a child run; this run waits for it.
	step("workflow.run", {
		workflow: name,
		inputs: z.record(name, template).default({}),
	}),
	// A web request; the body is parsed as JSON when it is JSON.
	step("http", {
		method: z.enum(["GET", "POST", "PUT", "PATCH", "DELETE"]).default("GET"),
		url: template,
		headers: z.record(z.string(), template).default({}),
		body: template.optional(),
		allowFailure: z.boolean().default(false),
		timeoutSeconds: z.number().int().min(1).max(300).default(30),
	}),
	// Waits a number of minutes, or for an app event that `when` (over
	// `event.*` and the run context) accepts, going on through `timeout`
	// when none comes in time.
	step("wait", {
		minutes: z.number().positive().max(10_080).optional(),
		event: eventName.optional(),
		when: condition.optional(),
		timeoutMinutes: z.number().positive().max(43_200).default(1440),
	}),
	step("if", { condition }),
	// Goes on through the port named like the value, or `default`.
	step("switch", {
		value: template,
		cases: z.array(z.string().min(1)).min(1),
	}),
	// Runs its body once per item of the list at `items`, a path of the run
	// context, which the body reads as `loops.<id>.item` and `.index`.
	step("forEach", {
		items: z.string().min(1),
		body: name,
		limit: z.number().int().min(1).max(100),
	}),
	// Runs each branch at once as a run of its own in the same worktree, and
	// goes on once all have succeeded: its next step is the join.
	step("parallel", {
		branches: z.array(name).min(2).max(8),
	}),
	step("repeat", {
		// The first step of the loop's body; the body ends where a step has no
		// next step.
		body: name,
		until: condition,
		limit: z.number().int().min(1).max(20),
	}),
]);

const weekday = z.enum(["mon", "tue", "wed", "thu", "fri", "sat", "sun"]);

// What starts a workflow besides a person: a time, or an app event. A
// trigger does nothing until a person arms the workflow for a project.
export const workflowTrigger = z.discriminatedUnion("type", [
	z.strictObject({
		type: z.literal("schedule"),
		// Local time, `HH:MM`, on the given days (every day when left out).
		at: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM"),
		days: z.array(weekday).min(1).optional(),
		// Run once after start-up when a time passed while yaa was closed.
		catchUp: z.boolean().default(false),
	}),
	z.strictObject({
		type: z.literal("interval"),
		minutes: z.number().int().min(5).max(10080),
	}),
	z.strictObject({
		type: z.literal("event"),
		event: eventName,
		// Checked against `{ event }`; the run starts only when it holds.
		when: condition.optional(),
	}),
]);

export const workflowStage = z.strictObject({
	id: name,
	title: z.string().min(1),
});

export const workflowDefinition = z.strictObject({
	id: name,
	name: z.string().min(1),
	description: z.string().default(""),
	inputs: z.record(name, workflowInput).default({}),
	stages: z.array(workflowStage).default([]),
	triggers: z.array(workflowTrigger).default([]),
	// How many runs of this workflow may be active in one project at once.
	concurrency: z.number().int().min(1).max(10).default(1),
	start: name,
	steps: z.record(name, workflowStep),
});

// What the loaded plugins add to workflows, each with the plugin that
// contributes it.
export const workflowCatalog = z.object({
	steps: z.array(pluginStepType.extend({ plugin: z.string() })),
	events: z.array(pluginWorkflowEvent.extend({ plugin: z.string() })),
	views: z.array(pluginWorkflowView.extend({ plugin: z.string() })),
});

// The step types core has, each with its settings' schema.
export const builtInSteps = workflowStep.options.filter(
	(option): option is Exclude<typeof option, typeof pluginStep> =>
		option !== pluginStep,
);

// The schema of one setting of a plugin step: a default fills it in, and
// an optional one may be left out.
const settingSchema = (setting: PluginStepSetting): z.ZodType => {
	const { default: given, optional } = setting;
	const loose = optional === true || given !== undefined;
	switch (setting.type) {
		case "number":
			return typeof given === "number"
				? z.number().default(given)
				: loose
					? z.number().optional()
					: z.number();
		case "boolean":
			return typeof given === "boolean"
				? z.boolean().default(given)
				: loose
					? z.boolean().optional()
					: z.boolean();
		case "choice": {
			const choice = z.enum(setting.options ?? []);
			return typeof given === "string"
				? choice.default(given)
				: loose
					? choice.optional()
					: choice;
		}
		case "text":
		case "longText":
			return typeof given === "string"
				? z.string().default(given)
				: loose
					? z.string().optional()
					: z.string();
	}
};

// The schema of a plugin step's settings, from what the plugin declares.
export const pluginStepSettings = (type: PluginStepType) =>
	z.strictObject(
		Object.fromEntries(
			Object.entries(type.settings).map(([key, setting]) => [
				key,
				settingSchema(setting),
			]),
		),
	);

// The ports each step type has: one way out, or the named ones. A switch's
// are its cases and `default`.
const STEP_PORTS: Record<
	Exclude<WorkflowStep["type"], "switch">,
	readonly string[]
> = {
	plugin: ["next"],
	"worktree.create": ["next"],
	"agent.prompt": ["next"],
	"agent.review": ["next"],
	shell: ["next"],
	git: ["next"],
	"change.create": ["next"],
	"change.waitChecks": ["next"],
	ask: ["next"],
	approve: ["approved", "rejected"],
	notify: ["next"],
	"issue.read": ["next"],
	"issue.comment": ["next"],
	"issue.move": ["next"],
	"kb.search": ["next"],
	"kb.ingest": ["next"],
	"kb.remember": ["next"],
	"bot.answer": ["next"],
	"message.reply": ["next"],
	"workflow.run": ["next"],
	http: ["next"],
	wait: ["next", "timeout"],
	if: ["true", "false"],
	repeat: ["next"],
	forEach: ["next"],
	parallel: ["next"],
};

export const stepPorts = (step: WorkflowStep): readonly string[] =>
	step.type === "switch"
		? [...step.with.cases, "default"]
		: STEP_PORTS[step.type];

// The steps a step runs inside it: a loop's body, or the branches of a
// parallel step.
export const innerStarts = (step: WorkflowStep): readonly string[] =>
	step.type === "repeat" || step.type === "forEach"
		? [step.with.body]
		: step.type === "parallel"
			? step.with.branches
			: [];

// The ports of each step type, for the guide agents read.
export const PORTS_BY_TYPE = {
	...STEP_PORTS,
	switch: ["<each case>", "default"],
};

// The next step of each port the step names.
export const stepEdges = (
	step: WorkflowStep,
): [port: string, target: string][] => {
	const { next } = step;
	if (next === undefined) return [];
	if (typeof next === "string") return [[stepPorts(step)[0] ?? "next", next]];
	return Object.entries(next);
};

// The workflow without where its steps sit on the canvas: what a run does,
// so moving a step neither disarms triggers nor marks runs as changed.
export const behaviourOf = (definition: WorkflowDefinition): string =>
	JSON.stringify({
		...definition,
		steps: Object.fromEntries(
			Object.entries(definition.steps).map(([id, { at: _at, ...step }]) => [
				id,
				step,
			]),
		),
	});

// The fields of `value` that differ from their schema's default.
const withoutDefaults = (
	shape: Readonly<Record<string, z.core.SomeType>>,
	value: Record<string, unknown>,
) =>
	Object.fromEntries(
		Object.entries(value).filter(([key, one]) => {
			const schema = shape[key];
			return !(
				schema instanceof z.ZodDefault &&
				JSON.stringify(one) === JSON.stringify(schema.def.defaultValue)
			);
		}),
	);

// The workflow as a file holds it: without the settings that only repeat
// their defaults, so a file the editor saves stays as short as one written
// by hand.
export const leanDefinition = (
	definition: WorkflowDefinition,
): Record<string, unknown> => ({
	...withoutDefaults(workflowDefinition.shape, definition),
	steps: Object.fromEntries(
		Object.entries(definition.steps).map(([id, step]) => {
			if (step.type === "plugin") return [id, step];
			const option = builtInSteps.find(
				(one) => one.shape.type.value === step.type,
			);
			return [
				id,
				option === undefined
					? step
					: {
							...step,
							with: withoutDefaults(option.shape.with.shape, step.with),
						},
			];
		}),
	),
});

// Where a workflow comes from: a project's `.yaa/workflows/`, or the app's
// data folder.
export const workflowScope = z.enum(["project", "app"]);

export type WorkflowInputType = z.infer<typeof workflowInputType>;
export type WorkflowInput = z.infer<typeof workflowInput>;
export type AgentChoice = z.infer<typeof agentChoice>;
export type OutputField = z.infer<typeof outputField>;
export type AskField = z.infer<typeof askField>;
export type AskShow = z.infer<typeof askShow>;
export type WorkflowStep = z.infer<typeof workflowStep>;
export type WorkflowStepIn = z.input<typeof workflowStep>;
export type WorkflowTrigger = z.infer<typeof workflowTrigger>;
export type WorkflowStage = z.infer<typeof workflowStage>;
export type WorkflowDefinition = z.infer<typeof workflowDefinition>;
export type WorkflowDefinitionIn = z.input<typeof workflowDefinition>;
export type WorkflowScope = z.infer<typeof workflowScope>;
export type PluginStepSetting = z.infer<typeof pluginStepSetting>;
export type PluginStepType = z.infer<typeof pluginStepType>;
export type PluginWorkflowEvent = z.infer<typeof pluginWorkflowEvent>;
export type PluginWorkflowView = z.infer<typeof pluginWorkflowView>;
export type WorkflowCatalog = z.infer<typeof workflowCatalog>;
export type StepPosition = z.infer<typeof position>;
