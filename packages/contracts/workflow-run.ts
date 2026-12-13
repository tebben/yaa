import * as z from "zod";
import { appEvent, loggedEvent } from "./app-events.ts";
import { botEvents, botRequests } from "./bots.ts";
import { defineProtocol } from "./lib/define.ts";
import {
	agentChoice,
	askField,
	askShow,
	workflowCatalog,
	workflowDefinition,
	workflowInput,
	workflowScope,
	workflowStage,
	workflowStep,
	workflowTrigger,
} from "./workflow.ts";

// Runs of workflows (docs/spec/10-workflows.md, Runs): what core logs of each,
// what a view sees, and the requests that start and steer them.

// What the user picked for each input as the run starts. Core reads the rest,
// such as an issue's description, itself.
export const inputValue = z.union([
	z.strictObject({
		kind: z.literal("issue"),
		tracker: z.string().min(1),
		key: z.string().min(1),
		title: z.string(),
		url: z.string(),
	}),
	z.strictObject({ kind: z.literal("change"), number: z.number().int() }),
	z.strictObject({ kind: z.literal("worktree"), id: z.string().min(1) }),
	z.strictObject({ kind: z.literal("project"), id: z.string().min(1) }),
	z.strictObject({ kind: z.literal("agent"), agent: agentChoice }),
	z.strictObject({ kind: z.literal("text"), text: z.string() }),
]);

// An Ask as the user sees it, its templates filled in.
export const askView = z.object({
	title: z.string(),
	body: z.string(),
	// A worktree field's options are the project's worktrees by branch.
	fields: z.array(askField.extend({ default: z.string().optional() })),
	show: z.array(askShow),
	// Approve and Reject, or one Submit.
	approve: z.boolean(),
});

// Why a run waits. `ask`, `interrupted`, `paused` and `takenOver` wait on
// the user; `checks` waits on the change request's checks; `run` on the
// child runs a workflow.run or parallel step started; `time` and `event` on
// a wait step; `retry` before a declared retry.
export const waitReason = z.enum([
	"ask",
	"interrupted",
	"paused",
	"takenOver",
	"checks",
	"run",
	"time",
	"event",
	"retry",
]);

// Who or what started a run: a person, an agent through `workflow_run`, a
// schedule, an app event, another run's workflow.run step, or a person
// test-running the workflow from a step with an earlier run's context.
export const runTrigger = z.discriminatedUnion("kind", [
	z.object({ kind: z.literal("manual") }),
	z.object({ kind: z.literal("test"), run: z.string(), step: z.string() }),
	z.object({ kind: z.literal("agent") }),
	z.object({ kind: z.literal("schedule"), at: z.number() }),
	z.object({ kind: z.literal("event"), event: appEvent }),
	z.object({
		kind: z.literal("workflow"),
		run: z.string(),
		step: z.string(),
	}),
]);

// What a run nobody watches may not do on its own
// (docs/spec/10-workflows.md, Guardrails): null for a run a person started.
export const runGuard = z
	.object({
		// Push and open change requests without an Ask first.
		pushWithoutAsking: z.boolean(),
	})
	.nullable();

export const stepRunState = z.enum([
	"running",
	"waiting",
	"succeeded",
	"failed",
	"skipped",
	"cancelled",
]);

// The run log: core appends each and derives the run from them, so a run is
// the same after a restart.
export const runEvent = z.discriminatedUnion("type", [
	z.object({
		type: z.literal("run.started"),
		inputs: z.record(z.string(), inputValue),
		// The inputs as templates read them, such as an issue with its
		// description, read once as the run starts.
		values: z.record(z.string(), z.unknown()),
		trigger: runTrigger,
		guard: runGuard.default(null),
		// Over a limit of runs at once: it waits for run.released.
		queued: z.boolean().default(false),
		// A test run's step outputs, taken from the run it tests with.
		outputs: z
			.record(z.string(), z.record(z.string(), z.unknown()))
			.default({}),
	}),
	z.object({ type: z.literal("run.released") }),
	z.object({ type: z.literal("run.worktree"), worktree: z.string() }),
	z.object({
		type: z.literal("run.chat"),
		agent: z.string(),
		chat: z.string(),
	}),
	z.object({ type: z.literal("step.started"), step: z.string() }),
	z.object({
		type: z.literal("step.waiting"),
		step: z.string(),
		reason: waitReason,
		ask: askView.optional(),
		// The child run a `run` wait is for; a parallel step's are found by
		// what started them.
		child: z.string().optional(),
		// The branch runs a `run` wait of a parallel step is for.
		children: z.array(z.string()).optional(),
		// When a `time`, `event` or `retry` wait, or an Ask's timeout, ends.
		until: z.number().optional(),
	}),
	// The user answered the step's Ask.
	z.object({
		type: z.literal("step.answered"),
		step: z.string(),
		values: z.record(z.string(), z.string()),
	}),
	z.object({
		type: z.literal("step.succeeded"),
		step: z.string(),
		output: z.record(z.string(), z.unknown()),
		port: z.string(),
		// Marked done by the user rather than finished.
		marked: z.boolean().optional(),
		// A parallel step's branches: the outputs of their steps.
		merged: z.record(z.string(), z.record(z.string(), z.unknown())).optional(),
	}),
	// The user skipped the step: the run goes on through its first port.
	z.object({ type: z.literal("step.skipped"), step: z.string() }),
	// The user changed a step for this run only (Edit and continue).
	z.object({
		type: z.literal("run.edited"),
		step: z.string(),
		definition: workflowStep,
	}),
	z.object({
		type: z.literal("step.failed"),
		step: z.string(),
		reason: z.string(),
	}),
	// Lines a step wrote, such as a shell command's output.
	z.object({
		type: z.literal("step.log"),
		step: z.string(),
		text: z.string(),
	}),
	// A repeat step's body starts its next round.
	z.object({
		type: z.literal("loop.round"),
		step: z.string(),
		round: z.number().int(),
	}),
	// Pause after step, asked for or taken back.
	z.object({ type: z.literal("run.pauseRequested"), on: z.boolean() }),
	z.object({ type: z.literal("run.cancelled"), reason: z.string() }),
	z.object({ type: z.literal("run.succeeded") }),
]);

export const runState = z.enum([
	"queued",
	"running",
	"waiting",
	"failed",
	"succeeded",
	"cancelled",
]);

// One step of the timeline: a step each time it ran, so a loop's rounds
// show one after the other.
export const stepRun = z.object({
	step: z.string(),
	// The step's type, or a plugin step's `uses`, such as "hello.shout".
	type: z.string(),
	title: z.string(),
	stage: z.string().nullable(),
	state: stepRunState,
	// The round of each loop it is in, outermost first.
	rounds: z.array(z.number().int()),
	attempt: z.number().int(),
	startedAt: z.number(),
	endedAt: z.number().nullable(),
	output: z.record(z.string(), z.unknown()).nullable(),
	error: z.string().nullable(),
	log: z.string(),
	marked: z.boolean(),
});

export const workflowRef = z.object({
	id: z.string(),
	name: z.string(),
	scope: workflowScope,
});

export const workflowRun = z.object({
	id: z.string(),
	workflow: workflowRef,
	project: z.string(),
	worktree: z.string().nullable(),
	// What the run is about, such as the issue's key and title.
	subject: z.object({ key: z.string().nullable(), title: z.string() }),
	state: runState,
	waiting: z
		.object({
			reason: waitReason,
			step: z.string(),
			ask: askView.nullable(),
			child: z.string().nullable(),
			// A parallel step's branch runs, or the one child run.
			children: z.array(z.string()),
			until: z.number().nullable(),
		})
		.nullable(),
	trigger: runTrigger,
	guard: runGuard,
	// The step running, waiting or failed.
	current: z.string().nullable(),
	stage: workflowStage.nullable(),
	stages: z.array(workflowStage),
	// The round of the innermost loop and its limit, as "2/3".
	round: z.string().nullable(),
	error: z.string().nullable(),
	pauseRequested: z.boolean(),
	steps: z.array(stepRun),
	chats: z.record(z.string(), z.string()),
	startedAt: z.number(),
	endedAt: z.number().nullable(),
	// The definition the run started with, which it keeps.
	definition: workflowDefinition,
	// The workflow's file no longer matches that definition.
	definitionChanged: z.boolean(),
	// The change request a step opened, for Yours to merge.
	change: z.object({ number: z.number().int(), url: z.string() }).nullable(),
});

// A workflow as the project offers it.
export const workflowEntry = z.object({
	id: z.string(),
	name: z.string(),
	description: z.string(),
	scope: workflowScope,
	// The project of a project workflow; null for an app workflow.
	project: z.string().nullable(),
	file: z.string(),
	inputs: z.record(z.string(), workflowInput),
	stages: z.array(workflowStage),
	// Problems that keep it from running, by step where there is one.
	errors: z.array(
		z.object({ step: z.string().nullable(), message: z.string() }),
	),
	// Saved by an agent and not yet opened by the user.
	draft: z.boolean(),
	// The projects an app workflow is turned off in: not offered there, and
	// its triggers do not fire there (W5).
	offIn: z.array(z.string()),
	definition: workflowDefinition.nullable(),
});

export const workflowTemplate = z.object({
	id: z.string(),
	name: z.string(),
	description: z.string(),
	// The plugin that offers it; null for one of core's.
	plugin: z.string().nullable(),
});

// A workflow's triggers in one project, and whether they are armed there.
export const triggerEntry = z.object({
	project: z.string(),
	scope: workflowScope,
	workflow: z.string(),
	name: z.string(),
	triggers: z.array(workflowTrigger),
	armed: z.boolean(),
	pushWithoutAsking: z.boolean(),
	// Armed once, then disarmed because its file changed.
	disarmedByChange: z.boolean(),
	// Why it cannot be armed, such as a problem in the file.
	blocked: z.string().nullable(),
	// The next time a schedule fires; null without one or when not armed.
	next: z.number().nullable(),
	lastFired: z.number().nullable(),
});

// A source of events yaa polls, such as the issues assigned to the user,
// for as long as an armed trigger listens to it.
export const sensorEntry = z.object({
	project: z.string(),
	event: z.string(),
	lastPoll: z.number().nullable(),
	nextPoll: z.number().nullable(),
	error: z.string().nullable(),
});

export const runAction = z.enum([
	"pause",
	"unpause",
	"takeOver",
	"resume",
	"retry",
	"markDone",
	"skip",
	"cancel",
]);

const runParams = z.object({ run: z.string() });

export const workflowRequests = {
	// The workflows offered in a project, app workflows included; every
	// workflow of every project without one.
	"workflows.list": {
		params: z.object({ project: z.string().optional() }),
		result: z.object({ workflows: z.array(workflowEntry) }),
	},
	"workflows.templates": {
		params: z.object({}),
		result: z.object({ templates: z.array(workflowTemplate) }),
	},
	// Copies a template, core's or a plugin's, into the project or the app.
	"workflows.addTemplate": {
		params: z.object({
			template: z.string(),
			scope: workflowScope,
			project: z.string(),
		}),
		result: z.object({ file: z.string() }),
	},
	// Writes the workflow's file, a draft staying a draft. The definition
	// must fit the schema; problems of its steps are kept and listed.
	"workflows.save": {
		params: z.object({
			scope: workflowScope,
			// The project of a project workflow; "" for an app workflow.
			project: z.string(),
			workflow: z.string(),
			draft: z.boolean(),
			definition: z.unknown(),
		}),
		result: z.object({ file: z.string() }),
	},
	// What the loaded plugins add to workflows: step types, events, views.
	"workflows.catalog": {
		params: z.object({}),
		result: workflowCatalog,
	},
	// Turns an app workflow off in one project, or on again; turning it off
	// disarms its triggers there.
	"workflows.setOff": {
		params: z.object({
			project: z.string(),
			workflow: z.string(),
			off: z.boolean(),
		}),
		result: z.object({}),
	},
	// The problems of a workflow as it would be saved.
	"workflows.check": {
		params: z.object({ definition: z.unknown() }),
		result: z.object({
			problems: z.array(
				z.object({ step: z.string().nullable(), message: z.string() }),
			),
		}),
	},
	// Has the workflow model draft a change to the workflow from what the
	// user typed: the whole new definition, to keep or drop.
	"workflows.generate": {
		params: z.object({
			definition: workflowDefinition,
			request: z.string().min(1),
		}),
		result: z.object({ definition: workflowDefinition }),
	},
	// Runs the saved workflow from `step` with the inputs, worktree and step
	// outputs of its latest run in the project.
	"workflows.testRun": {
		params: z.object({
			project: z.string(),
			scope: workflowScope,
			workflow: z.string(),
			step: z.string(),
		}),
		result: z.object({ run: z.string() }),
	},
	// Keeps an agent's draft as the project's workflow.
	"workflows.keepDraft": {
		params: z.object({ project: z.string(), workflow: z.string() }),
		result: z.object({}),
	},
	// A project's runs, or every run, newest first.
	"workflows.runs": {
		params: z.object({ project: z.string().optional() }),
		result: z.object({ runs: z.array(workflowRun) }),
	},
	"workflows.run": {
		params: runParams,
		result: z.object({ run: workflowRun }),
	},
	"workflows.start": {
		params: z.object({
			project: z.string(),
			scope: workflowScope,
			workflow: z.string(),
			inputs: z.record(z.string(), inputValue),
		}),
		result: z.object({ run: z.string() }),
	},
	// Every workflow with triggers, per project; the sensors polling, and
	// the latest app events with what each started.
	"workflows.triggers": {
		params: z.object({ project: z.string().optional() }),
		result: z.object({
			triggers: z.array(triggerEntry),
			sensors: z.array(sensorEntry),
			events: z.array(loggedEvent),
		}),
	},
	"workflows.arm": {
		params: z.object({
			project: z.string(),
			scope: workflowScope,
			workflow: z.string(),
			armed: z.boolean(),
			pushWithoutAsking: z.boolean().default(false),
		}),
		result: z.object({}),
	},
	// The user's answer to the run's Ask. `approved` is for an Approve;
	// `note` goes with a Reject.
	"workflows.answer": {
		params: runParams.extend({
			step: z.string(),
			values: z.record(z.string(), z.string()),
			approved: z.boolean().optional(),
			note: z.string().optional(),
		}),
		result: z.object({}),
	},
	// Resume and Retry may name the step to go on at.
	"workflows.act": {
		params: runParams.extend({
			action: runAction,
			from: z.string().optional(),
		}),
		result: z.object({}),
	},
	// Edit and continue: the waiting or failed step, changed for this run
	// only, runs again.
	"workflows.editStep": {
		params: runParams.extend({ step: z.string(), definition: workflowStep }),
		result: z.object({}),
	},
	// What the run's agents used: tokens and agent time of its chats.
	"workflows.usage": {
		params: runParams,
		result: z.object({
			inputTokens: z.number(),
			outputTokens: z.number(),
			agentMs: z.number(),
		}),
	},
} as const;

export const workflowEvents = {
	"workflows.changed": z.object({}),
	"workflows.runChanged": z.object({ run: workflowRun }),
	"workflows.triggersChanged": z.object({}),
} as const;

// The part of core's protocol the workflows plugin and the app's start flow
// speak, which the plugin API's `workflows` namespace exposes.
// What the Workflows section asks of core, its bots included.
export const workflowUserProtocol = defineProtocol({
	requests: { ...workflowRequests, ...botRequests },
	events: { ...workflowEvents, ...botEvents },
});

export type InputValue = z.infer<typeof inputValue>;
export type AskView = z.infer<typeof askView>;
export type WaitReason = z.infer<typeof waitReason>;
export type StepRunState = z.infer<typeof stepRunState>;
export type RunEvent = z.infer<typeof runEvent>;
export type RunTrigger = z.infer<typeof runTrigger>;
export type RunGuard = z.infer<typeof runGuard>;
export type TriggerEntry = z.infer<typeof triggerEntry>;
export type SensorEntry = z.infer<typeof sensorEntry>;
export type RunState = z.infer<typeof runState>;
export type StepRun = z.infer<typeof stepRun>;
export type WorkflowRun = z.infer<typeof workflowRun>;
export type WorkflowEntry = z.infer<typeof workflowEntry>;
export type WorkflowTemplate = z.infer<typeof workflowTemplate>;
export type RunAction = z.infer<typeof runAction>;
export type WorkflowUserProtocol = typeof workflowUserProtocol;
