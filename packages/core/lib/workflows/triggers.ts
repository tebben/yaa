import { createHash } from "node:crypto";
import type {
	AppEvent,
	LoggedEvent,
	TriggerOutcome,
} from "@yaa/contracts/app-events";
import { errorMessage } from "@yaa/contracts/errors";
import type { IssueRef } from "@yaa/contracts/issue-tracker";
import { errorData, type Logger } from "@yaa/contracts/log";
import type { Project } from "@yaa/contracts/projects";
import {
	behaviourOf,
	type WorkflowDefinition,
	type WorkflowScope,
	type WorkflowTrigger,
} from "@yaa/contracts/workflow";
import type {
	RunTrigger,
	SensorEntry,
	TriggerEntry,
	WorkflowEntry,
} from "@yaa/contracts/workflow-run";
import type { EventBus } from "../events/event-bus.ts";
import type {
	Arming,
	WorkflowArmingStore,
} from "../storage/workflow-arming-store.ts";
import { nextFire, scheduleDue } from "./schedule.ts";
import { triggeredInputs, triggerMatches } from "./trigger-match.ts";
import type { Workflows } from "./workflows.ts";

export type TriggersOptions = {
	workflows: Pick<Workflows, "list" | "startTriggered">;
	store: WorkflowArmingStore;
	bus: Pick<EventBus, "subscribe" | "publish" | "recent">;
	projects(): readonly Project[];
	// The open issues assigned to the signed-in user in the project's tracker.
	assigned(project: string): Promise<IssueRef[]>;
	changed(): void;
	log: Logger;
	now?: () => number;
};

const TICK_MS = 30_000;
const SENSOR_MS = 5 * 60_000;
const SENSOR_MAX_MS = 60 * 60_000;

type Offered = {
	project: string;
	entry: WorkflowEntry & { definition: WorkflowDefinition };
	arming: Arming | undefined;
	armed: boolean;
};

type Sensor = {
	lastPoll: number | null;
	nextPoll: number;
	error: string | null;
	failures: number;
	// The keys assigned at the last poll; null until the first, which only
	// remembers.
	seen: Set<string> | null;
};

export const definitionHash = (definition: WorkflowDefinition) =>
	createHash("sha256")
		.update(behaviourOf(definition))
		.digest("hex")
		.slice(0, 16);

const isTime = (
	trigger: WorkflowTrigger,
): trigger is Extract<WorkflowTrigger, { type: "schedule" | "interval" }> =>
	trigger.type === "schedule" || trigger.type === "interval";

// Why the workflow cannot be armed, if it cannot.
const blockedBy = (
	entry: WorkflowEntry & { definition: WorkflowDefinition },
) => {
	if (entry.errors.length > 0) {
		return `Fix the workflow first: ${entry.errors.map(({ message }) => message).join("; ")}`;
	}
	for (const input of Object.values(entry.definition.inputs)) {
		if (input.type === "agent" && input.default.permissionMode === "allow") {
			return `${input.title} uses Bypass, which a run nobody started by hand may not: pick Manual or Auto`;
		}
	}
	return null;
};

// Workflow triggers (docs/spec/10-workflows.md, Triggers): what the user
// armed in each project, the schedules that fire, the events that start
// runs, and the sensors that poll while an armed trigger listens.
export const createTriggers = ({
	workflows,
	store,
	bus,
	projects,
	assigned,
	changed,
	log,
	now = Date.now,
}: TriggersOptions) => {
	const sensors = new Map<string, Sensor>();
	let timer: ReturnType<typeof setInterval> | undefined;
	let ticking = false;

	const sameArming =
		(project: string, scope: WorkflowScope, workflow: string) =>
		(one: Arming) =>
			one.project === project &&
			one.scope === scope &&
			one.workflow === workflow;

	// The workflows with triggers each project offers, and how each is armed.
	const offered = async (only?: readonly string[]): Promise<Offered[]> => {
		const armings = store.all();
		const chosen = projects().filter(
			({ id }) => only === undefined || only.includes(id),
		);
		const lists = await Promise.all(
			chosen.map(async (project) => ({
				project: project.id,
				entries: await workflows.list(project.id),
			})),
		);
		return lists.flatMap(({ project, entries }) =>
			entries.flatMap((entry) => {
				const { definition } = entry;
				if (definition === null || entry.draft) return [];
				if (entry.offIn.includes(project)) return [];
				if (definition.triggers.length === 0) return [];
				const arming = armings.find(sameArming(project, entry.scope, entry.id));
				return [
					{
						project,
						entry: { ...entry, definition },
						arming,
						armed:
							arming !== undefined &&
							arming.hash === definitionHash(definition) &&
							blockedBy({ ...entry, definition }) === null,
					},
				];
			}),
		);
	};

	const outcome = (
		{ project, entry }: Offered,
		result: { run: string } | { skipped: string },
	): TriggerOutcome => ({
		workflow: entry.id,
		name: entry.name,
		project,
		run: "run" in result ? result.run : null,
		skipped: "skipped" in result ? result.skipped : null,
	});

	const fire = async (
		one: Offered,
		trigger: RunTrigger,
		event: AppEvent | null,
	): Promise<TriggerOutcome> => {
		const filled = triggeredInputs(one.entry.definition, one.project, event);
		if ("problem" in filled) return outcome(one, { skipped: filled.problem });
		try {
			const { run } = await workflows.startTriggered({
				project: one.project,
				scope: one.entry.scope,
				definition: one.entry.definition,
				inputs: filled.inputs,
				trigger,
				guard: { pushWithoutAsking: one.arming?.pushWithoutAsking ?? false },
			});
			return outcome(one, { run });
		} catch (error) {
			return outcome(one, { skipped: errorMessage(error) });
		}
	};

	bus.subscribe(async (event) => {
		const all = await offered(
			event.project === null ? undefined : [event.project],
		);
		const outcomes: TriggerOutcome[] = [];
		for (const one of all) {
			if (one.arming === undefined) continue;
			const matching = one.entry.definition.triggers.some((trigger) =>
				triggerMatches(trigger, event),
			);
			if (!matching) continue;
			outcomes.push(
				one.armed
					? await fire(one, { kind: "event", event }, event)
					: outcome(one, {
							skipped:
								blockedBy(one.entry) ??
								"Its file changed since it was armed: arm it again",
						}),
			);
		}
		return outcomes;
	});

	const listensForAssigned = (one: Offered) =>
		one.armed &&
		one.entry.definition.triggers.some(
			(trigger) =>
				trigger.type === "event" && trigger.event === "issue.assigned",
		);

	const poll = async (project: string, sensor: Sensor) => {
		const at = now();
		sensor.lastPoll = at;
		try {
			const issues = await assigned(project);
			const before = sensor.seen;
			sensor.seen = new Set(issues.map(({ key }) => key));
			sensor.error = null;
			sensor.failures = 0;
			sensor.nextPoll = at + SENSOR_MS;
			if (before === null) return;
			for (const issue of issues) {
				if (!before.has(issue.key)) {
					bus.publish({ type: "issue.assigned", project, issue });
				}
			}
		} catch (error) {
			sensor.error = errorMessage(error);
			sensor.failures += 1;
			sensor.nextPoll =
				at + Math.min(SENSOR_MS * 2 ** sensor.failures, SENSOR_MAX_MS);
		}
	};

	// Fires the schedules that are due and polls the sensors that are.
	const tick = async () => {
		const armings = store.all();
		if (armings.length === 0 && sensors.size === 0) return;
		const all = (
			await offered([...new Set(armings.map(({ project }) => project))])
		).filter(({ armed }) => armed);
		let moved = false;
		for (const one of all) {
			const { arming } = one;
			if (arming === undefined) continue;
			for (const trigger of one.entry.definition.triggers.filter(isTime)) {
				const at = now();
				const due = scheduleDue(
					trigger,
					arming.lastFired ?? arming.armedAt,
					at,
				);
				if (due === "wait") continue;
				store.fired(one.project, one.entry.scope, one.entry.id, at);
				moved = true;
				if (due === "missed") {
					log.info(
						`workflow ${one.entry.id} skipped a schedule missed while yaa was closed`,
					);
					break;
				}
				const done = await fire(one, { kind: "schedule", at }, null);
				if (done.skipped !== null) {
					log.warn(`workflow ${one.entry.id} could not start on its schedule`, {
						reason: done.skipped,
					});
				}
				break;
			}
		}
		const listening = new Set(
			all.filter(listensForAssigned).map(({ project }) => project),
		);
		for (const project of sensors.keys()) {
			if (!listening.has(project)) {
				sensors.delete(project);
				moved = true;
			}
		}
		for (const project of listening) {
			let sensor = sensors.get(project);
			if (sensor === undefined) {
				sensor = {
					lastPoll: null,
					nextPoll: now(),
					error: null,
					failures: 0,
					seen: null,
				};
				sensors.set(project, sensor);
			}
			if (sensor.nextPoll <= now()) {
				await poll(project, sensor);
				moved = true;
			}
		}
		if (moved) changed();
	};

	const runTick = () => {
		if (ticking) return;
		ticking = true;
		tick()
			.catch((error: unknown) =>
				log.warn("workflow triggers failed", errorData(error)),
			)
			.finally(() => {
				ticking = false;
			});
	};

	return {
		start() {
			timer = setInterval(runTick, TICK_MS);
			timer.unref();
			runTick();
		},
		stop() {
			clearInterval(timer);
		},
		async state(project?: string): Promise<{
			triggers: TriggerEntry[];
			sensors: SensorEntry[];
			events: LoggedEvent[];
		}> {
			const all = await offered(project === undefined ? undefined : [project]);
			return {
				triggers: all.map((one) => {
					const { arming, entry, armed } = one;
					const times = entry.definition.triggers.filter(isTime);
					const since = arming?.lastFired ?? arming?.armedAt ?? now();
					return {
						project: one.project,
						scope: entry.scope,
						workflow: entry.id,
						name: entry.name,
						triggers: entry.definition.triggers,
						armed,
						pushWithoutAsking: armed && arming?.pushWithoutAsking === true,
						disarmedByChange:
							arming !== undefined &&
							arming.hash !== definitionHash(entry.definition),
						blocked: blockedBy(entry),
						next:
							armed && times.length > 0
								? Math.min(...times.map((trigger) => nextFire(trigger, since)))
								: null,
						lastFired: arming?.lastFired ?? null,
					};
				}),
				sensors: [...sensors]
					.filter(([id]) => project === undefined || id === project)
					.map(([id, sensor]) => ({
						project: id,
						event: "issue.assigned",
						lastPoll: sensor.lastPoll,
						nextPoll: sensor.nextPoll,
						error: sensor.error,
					})),
				events: bus
					.recent()
					.filter(
						({ event }) =>
							project === undefined ||
							event.project === null ||
							event.project === project,
					),
			};
		},
		async arm(params: {
			project: string;
			scope: WorkflowScope;
			workflow: string;
			armed: boolean;
			pushWithoutAsking: boolean;
		}) {
			const { project, scope, workflow } = params;
			if (!params.armed) {
				store.disarm(project, scope, workflow);
			} else {
				const one = (await offered([project])).find(
					({ entry }) => entry.id === workflow && entry.scope === scope,
				);
				if (one === undefined) {
					throw new Error("There is no such workflow with triggers");
				}
				const blocked = blockedBy(one.entry);
				if (blocked !== null) throw new Error(blocked);
				store.arm({
					project,
					scope,
					workflow,
					hash: definitionHash(one.entry.definition),
					pushWithoutAsking: params.pushWithoutAsking,
					armedAt: now(),
				});
			}
			changed();
			runTick();
		},
	};
};

export type Triggers = ReturnType<typeof createTriggers>;
