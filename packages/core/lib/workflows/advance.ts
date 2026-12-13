import { stepEdges, type WorkflowDefinition } from "@yaa/contracts/workflow";
import type { RunEvent } from "@yaa/contracts/workflow-run";
import { holds } from "./condition.ts";
import { type RunCore, reduceRun } from "./run-state.ts";
import { valueAt } from "./template.ts";

// The list a forEach step goes through: what its path holds, or nothing.
export const itemsOf = (path: string, context: unknown): unknown[] => {
	const value = valueAt(context, path);
	return Array.isArray(value) ? value : [];
};

// What follows a step that ended through `port` (docs/spec/10-workflows.md,
// Runs): the step its port leads to; at the end of a repeat's body, its next
// round or the step after it; at the end of a forEach's body, its next item
// or the step after it; at the end of the graph, success. A step the
// run is to pause before waits instead of starting. `context` is the run's
// context as templates and conditions read it.
export const advance = (
	definition: WorkflowDefinition,
	run: RunCore,
	context: (run: RunCore) => unknown,
	finished: { step: string; port: string },
	now: number,
): RunEvent[] => {
	const events: RunEvent[] = [];
	let current = run;
	const add = (event: RunEvent) => {
		events.push(event);
		current = reduceRun(definition, current, { at: now, event });
	};
	const start = (step: string) => {
		if (current.pauseRequested) {
			add({ type: "step.waiting", step, reason: "paused" });
		} else {
			add({ type: "step.started", step });
		}
	};
	let from = finished;
	for (;;) {
		const step = definition.steps[from.step];
		const target =
			step === undefined
				? undefined
				: stepEdges(step).find(([port]) => port === from.port)?.[1];
		if (target !== undefined) {
			start(target);
			return events;
		}
		const loop = current.loops.at(-1);
		if (loop === undefined) {
			add({ type: "run.succeeded" });
			return events;
		}
		const repeat = definition.steps[loop.step];
		if (repeat?.type === "forEach") {
			const count = itemsOf(repeat.with.items, context(current)).length;
			if (loop.round < count) {
				add({ type: "loop.round", step: loop.step, round: loop.round + 1 });
				start(repeat.with.body);
				return events;
			}
			add({
				type: "step.succeeded",
				step: loop.step,
				output: { count },
				port: "next",
			});
			from = { step: loop.step, port: "next" };
			continue;
		}
		if (repeat?.type !== "repeat") {
			add({
				type: "run.cancelled",
				reason: `${loop.step} is not a loop`,
			});
			return events;
		}
		if (holds(repeat.with.until, context(current))) {
			add({
				type: "step.succeeded",
				step: loop.step,
				output: { rounds: loop.round },
				port: "next",
			});
			from = { step: loop.step, port: "next" };
			continue;
		}
		if (loop.round >= repeat.with.limit) {
			add({
				type: "step.failed",
				step: loop.step,
				reason: `Reached its limit of ${repeat.with.limit} rounds`,
			});
			return events;
		}
		add({ type: "loop.round", step: loop.step, round: loop.round + 1 });
		start(repeat.with.body);
		return events;
	}
};
