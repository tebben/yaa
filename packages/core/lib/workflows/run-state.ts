import type { WorkflowDefinition, WorkflowStep } from "@yaa/contracts/workflow";
import type {
	AskView,
	InputValue,
	RunEvent,
	RunGuard,
	RunState,
	RunTrigger,
	StepRun,
	WaitReason,
} from "@yaa/contracts/workflow-run";

export type LoggedRunEvent = { at: number; event: RunEvent };

export type Loop = { step: string; round: number };

// A run as its log says it stands (docs/spec/10-workflows.md, Runs).
export type RunCore = {
	state: RunState;
	inputs: Record<string, InputValue>;
	values: Record<string, unknown>;
	trigger: RunTrigger;
	guard: RunGuard;
	worktree: string | null;
	// The chat of each agent input.
	chats: Record<string, string>;
	// The latest output of each step that finished.
	outputs: Record<string, Record<string, unknown>>;
	timeline: StepRun[];
	// The repeat steps the current step is in, outermost first.
	loops: Loop[];
	// The step running, waiting or failed.
	current: string | null;
	waiting: {
		reason: WaitReason;
		step: string;
		ask: AskView | null;
		// The child run a `run` wait is for.
		child: string | null;
		// The runs a `run` wait waits for: the child, or a parallel step's
		// branches.
		children: string[];
		// When a timed wait ends.
		until: number | null;
	} | null;
	error: string | null;
	pauseRequested: boolean;
	startedAt: number;
	endedAt: number | null;
};

const LOG_LIMIT = 16_000;

export const emptyRun = (at: number): RunCore => ({
	state: "running",
	inputs: {},
	values: {},
	trigger: { kind: "manual" },
	guard: null,
	worktree: null,
	chats: {},
	outputs: {},
	timeline: [],
	loops: [],
	current: null,
	waiting: null,
	error: null,
	pauseRequested: false,
	startedAt: at,
	endedAt: null,
});

const latest = (run: RunCore, step: string) => {
	for (let index = run.timeline.length - 1; index >= 0; index -= 1) {
		if (run.timeline[index]?.step === step) return index;
	}
	return -1;
};

const updated = (
	run: RunCore,
	step: string,
	change: (entry: StepRun) => StepRun,
): StepRun[] => {
	const index = latest(run, step);
	if (index < 0) return run.timeline;
	return run.timeline.map((entry, at) =>
		at === index ? change(entry) : entry,
	);
};

const entry = (
	definition: WorkflowDefinition,
	run: RunCore,
	step: string,
	at: number,
	state: StepRun["state"],
): StepRun => {
	const found = definition.steps[step];
	const rounds = run.loops.map(({ round }) => round);
	const before = run.timeline[latest(run, step)];
	const again =
		before !== undefined &&
		before.rounds.join("/") === rounds.join("/") &&
		(before.state === "failed" ||
			before.state === "waiting" ||
			before.state === "cancelled");
	return {
		step,
		type: found?.type === "plugin" ? found.uses : (found?.type ?? "unknown"),
		title: found?.title ?? step,
		stage: found?.stage ?? null,
		state,
		rounds,
		attempt: again ? before.attempt + 1 : 1,
		startedAt: at,
		endedAt: null,
		output: null,
		error: null,
		log: "",
		marked: false,
	};
};

const ended = (run: RunCore, at: number, state: RunState): RunCore => ({
	...run,
	state,
	current: null,
	waiting: null,
	endedAt: at,
	timeline: run.timeline.map((one) =>
		one.state === "running" || one.state === "waiting"
			? { ...one, state: "cancelled", endedAt: at }
			: one,
	),
});

// The run after one more event of its log.
export const reduceRun = (
	definition: WorkflowDefinition,
	run: RunCore,
	{ at, event }: LoggedRunEvent,
): RunCore => {
	switch (event.type) {
		case "run.started":
			return {
				...emptyRun(at),
				state: event.queued ? "queued" : "running",
				inputs: event.inputs,
				values: event.values,
				trigger: event.trigger,
				guard: event.guard,
				outputs: event.outputs,
			};
		case "run.released":
			return { ...run, state: "running" };
		case "run.worktree":
			return { ...run, worktree: event.worktree };
		case "run.chat":
			return { ...run, chats: { ...run.chats, [event.agent]: event.chat } };
		case "step.started": {
			const step = definition.steps[event.step];
			const loops =
				step?.type === "repeat" || step?.type === "forEach"
					? [
							...run.loops.filter(({ step: id }) => id !== event.step),
							{ step: event.step, round: 1 },
						]
					: run.loops;
			const before = run.timeline[latest(run, event.step)];
			// A step paused before it started is that same entry; one cut off
			// while it ran or waited ends as it starts again.
			const timeline =
				before !== undefined &&
				before.state === "waiting" &&
				before.startedAt === before.endedAt
					? updated(run, event.step, (one) => ({
							...one,
							state: "running",
							startedAt: at,
							endedAt: null,
						}))
					: [
							...(before?.state === "waiting" || before?.state === "running"
								? updated(run, event.step, (one) => ({
										...one,
										state: "cancelled",
										endedAt: at,
									}))
								: run.timeline),
							entry(definition, run, event.step, at, "running"),
						];
			return {
				...run,
				state: "running",
				loops,
				current: event.step,
				waiting: null,
				error: null,
				timeline,
			};
		}
		case "step.waiting": {
			const index = latest(run, event.step);
			const running = run.timeline[index]?.state === "running";
			// A step to retry failed this attempt; the next is an entry of its own.
			const timeline = running
				? updated(run, event.step, (one) =>
						event.reason === "retry"
							? { ...one, state: "failed", endedAt: at }
							: { ...one, state: "waiting" },
					)
				: [
						...run.timeline,
						// Waiting before it started: endedAt marks it as not started.
						{
							...entry(definition, run, event.step, at, "waiting"),
							endedAt: at,
						},
					];
			return {
				...run,
				state: "waiting",
				current: event.step,
				waiting: {
					reason: event.reason,
					step: event.step,
					ask: event.ask ?? null,
					child: event.child ?? null,
					children:
						event.children ?? (event.child === undefined ? [] : [event.child]),
					until: event.until ?? null,
				},
				timeline,
				pauseRequested: event.reason === "paused" ? false : run.pauseRequested,
			};
		}
		case "step.answered":
			return {
				...run,
				state: "running",
				waiting: null,
				timeline: updated(run, event.step, (one) => ({
					...one,
					state: "running",
				})),
			};
		case "step.succeeded": {
			const step = definition.steps[event.step];
			const exists = latest(run, event.step) >= 0;
			const base = exists
				? run.timeline
				: [...run.timeline, entry(definition, run, event.step, at, "running")];
			const withEntry = { ...run, timeline: base };
			return {
				...run,
				timeline: updated(withEntry, event.step, (one) => ({
					...one,
					state: "succeeded",
					endedAt: at,
					output: event.output,
					error: null,
					marked: event.marked === true,
				})),
				outputs: {
					...run.outputs,
					...event.merged,
					[event.step]: event.output,
				},
				loops:
					step?.type === "repeat" || step?.type === "forEach"
						? run.loops.filter(({ step: id }) => id !== event.step)
						: run.loops,
				state: "running",
				current: null,
				waiting: null,
				error: null,
			};
		}
		case "step.failed":
			return {
				...run,
				state: "failed",
				current: event.step,
				waiting: null,
				error: event.reason,
				timeline: updated(run, event.step, (one) => ({
					...one,
					state: "failed",
					endedAt: at,
					error: event.reason,
				})),
			};
		case "step.skipped": {
			const exists = latest(run, event.step) >= 0;
			const base = exists
				? run.timeline
				: [...run.timeline, entry(definition, run, event.step, at, "running")];
			return {
				...run,
				timeline: updated({ ...run, timeline: base }, event.step, (one) => ({
					...one,
					state: "skipped",
					endedAt: at,
					error: null,
				})),
				outputs: { ...run.outputs, [event.step]: {} },
				loops: run.loops.filter(({ step: id }) => id !== event.step),
				state: "running",
				current: null,
				waiting: null,
				error: null,
			};
		}
		case "run.edited":
			return run;
		case "step.log":
			return {
				...run,
				timeline: updated(run, event.step, (one) => ({
					...one,
					log: `${one.log}${event.text}`.slice(-LOG_LIMIT),
				})),
			};
		case "loop.round":
			return {
				...run,
				loops: run.loops.map((loop) =>
					loop.step === event.step ? { ...loop, round: event.round } : loop,
				),
			};
		case "run.pauseRequested":
			return { ...run, pauseRequested: event.on };
		case "run.cancelled":
			return { ...ended(run, at, "cancelled"), error: event.reason };
		case "run.succeeded":
			return ended(run, at, "succeeded");
	}
};

export const replayRun = (
	definition: WorkflowDefinition,
	events: readonly LoggedRunEvent[],
): RunCore =>
	events.reduce(
		(run, event) => reduceRun(definition, run, event),
		emptyRun(events[0]?.at ?? 0),
	);

// Whether the run still goes on or waits: one such run per worktree.
export const isActive = (state: RunState) =>
	state === "queued" ||
	state === "running" ||
	state === "waiting" ||
	state === "failed";

// How often the step was retried since it last started fresh: the `retry`
// waits after the latest step that ended, or another step that started.
export const retriesOf = (
	events: readonly LoggedRunEvent[],
	step: string,
): number => {
	let count = 0;
	for (let index = events.length - 1; index >= 0; index -= 1) {
		const event = events[index]?.event;
		if (event === undefined) break;
		if (event.type === "step.waiting" && event.step === step) {
			if (event.reason === "retry") count += 1;
			continue;
		}
		if (
			event.type === "step.succeeded" ||
			event.type === "step.failed" ||
			event.type === "step.skipped" ||
			(event.type === "step.started" && event.step !== step)
		) {
			break;
		}
	}
	return count;
};

// The definition with one step changed, as Edit and continue does.
export const withStep = (
	definition: WorkflowDefinition,
	id: string,
	step: WorkflowStep,
): WorkflowDefinition => ({
	...definition,
	steps: { ...definition.steps, [id]: step },
});

// The definition a run runs: its workflow's, with the run's edits.
export const editedDefinition = (
	definition: WorkflowDefinition,
	events: readonly LoggedRunEvent[],
): WorkflowDefinition =>
	events.reduce(
		(current, { event }) =>
			event.type === "run.edited"
				? withStep(current, event.step, event.definition)
				: current,
		definition,
	);
