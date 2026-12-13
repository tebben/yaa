import * as z from "zod";
import { issueRef } from "./issue-tracker.ts";

// The app-wide event bus (docs/spec/10-workflows.md, Triggers): what core's
// features and its sensors publish, which event triggers start workflows on
// and the Triggers page lists. An event names its project where it has one.

// An event a plugin publishes, `<plugin>.<name>`, as its manifest's
// `workflowEvents` declares it.
export const pluginEventName = z
	.string()
	.regex(
		/^[a-z][a-z0-9-]*\.[A-Za-z][A-Za-z0-9.-]*$/,
		"Expected <plugin>.<name>",
	);

export const appEvent = z.discriminatedUnion("type", [
	// A worktree was made, by the user or a run; `issue` when made from one.
	z.object({
		type: z.literal("worktree.created"),
		project: z.string(),
		worktree: z.string(),
		branch: z.string(),
		issue: issueRef.nullable(),
	}),
	// A worktree's branch got a change request.
	z.object({
		type: z.literal("change.opened"),
		project: z.string(),
		worktree: z.string(),
		// The issue the worktree was made from.
		issue: issueRef.nullable(),
		number: z.number().int(),
		title: z.string(),
		url: z.string(),
	}),
	// A change request's checks ran to the end, on the same head.
	z.object({
		type: z.literal("checks.finished"),
		project: z.string(),
		worktree: z.string(),
		issue: issueRef.nullable(),
		number: z.number().int(),
		passed: z.boolean(),
	}),
	// A sensor saw an open issue newly assigned to the signed-in user.
	z.object({
		type: z.literal("issue.assigned"),
		project: z.string(),
		issue: issueRef,
	}),
	// Knowledge events name the project of a project's space, and none for
	// another space: they reach the workflows armed in every project.
	z.object({
		type: z.literal("kb.document.ingested"),
		project: z.string().nullable(),
		space: z.string(),
		document: z.number().int(),
		title: z.string(),
		source: z.number().int().nullable(),
	}),
	z.object({
		type: z.literal("kb.source.synced"),
		project: z.string().nullable(),
		space: z.string(),
		source: z.number().int(),
		queued: z.number().int(),
	}),
	// A bot heard a new message on one of its channels; the bot starts its
	// workflow with it. Its text is untrusted.
	z.object({
		type: z.literal("message.received"),
		project: z.string(),
		bot: z.string(),
		connector: z.string(),
		channel: z.string(),
		thread: z.string(),
		subject: z.string().nullable(),
		message: z.string(),
		author: z.string(),
		text: z.string(),
		url: z.string().nullable(),
	}),
	// What a plugin published (W5); without a project it reaches the
	// workflows armed in every project.
	z.object({
		type: z.literal("plugin"),
		plugin: z.string(),
		name: pluginEventName,
		project: z.string().nullable(),
		data: z.record(z.string(), z.unknown()),
	}),
]);

export const appEventType = z.enum([
	"worktree.created",
	"change.opened",
	"checks.finished",
	"issue.assigned",
	"kb.document.ingested",
	"kb.source.synced",
	"message.received",
]);

// What a trigger or a wait step listens for: one of core's events, or a
// plugin's by its name.
export const eventName = z.union([appEventType, pluginEventName]);

// The name a trigger or wait step knows the event by.
export const nameOf = (event: AppEvent): string =>
	event.type === "plugin" ? event.name : event.type;

// The events a sensor polls for rather than core seeing them happen.
export const SENSOR_EVENTS: ReadonlySet<AppEventType> = new Set([
	"issue.assigned",
	"message.received",
]);

// What an event did to a workflow with a trigger on it.
export const triggerOutcome = z.object({
	workflow: z.string(),
	name: z.string(),
	project: z.string(),
	// The run it started or queued, or why it started none.
	run: z.string().nullable(),
	skipped: z.string().nullable(),
});

export const loggedEvent = z.object({
	id: z.number().int(),
	at: z.number(),
	event: appEvent,
	outcomes: z.array(triggerOutcome),
});

export type AppEvent = z.infer<typeof appEvent>;
export type AppEventType = z.infer<typeof appEventType>;
export type EventName = z.infer<typeof eventName>;
export type TriggerOutcome = z.infer<typeof triggerOutcome>;
export type LoggedEvent = z.infer<typeof loggedEvent>;
