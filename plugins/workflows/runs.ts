import { nameOf } from "@yaa/contracts/app-events";
import type { AskShow, WorkflowStep } from "@yaa/contracts/workflow";
import type {
	RunAction,
	RunTrigger,
	StepRunState,
	WaitReason,
	WorkflowEntry,
	WorkflowRun,
} from "@yaa/contracts/workflow-run";
import type { WorktreeState } from "@yaa/contracts/worktree-state";

// How runs read in the Workflows section, on the overview board and in the
// Run panel (docs/spec/10-workflows.md). Pure, so it is tested without Svelte.

// Waits that are the user's to end.
const USER_WAITS: ReadonlySet<WaitReason> = new Set([
	"ask",
	"interrupted",
	"paused",
	"takenOver",
]);

// Whether the run waits on the user: an Ask, a stop, or a failure.
export const needsYou = (run: WorkflowRun): boolean =>
	run.state === "failed" ||
	(run.waiting !== null && USER_WAITS.has(run.waiting.reason));

// Whether the run still goes on, or waits for its turn.
export const isActive = (run: WorkflowRun): boolean =>
	run.state === "queued" ||
	run.state === "running" ||
	run.state === "waiting" ||
	run.state === "failed";

// The colour and glyph of a run, as its worktree's state would show it.
export const runTone = (run: WorkflowRun): WorktreeState => {
	if (run.state === "failed") return "error";
	if (run.state === "succeeded") return "done";
	if (run.state === "cancelled" || run.state === "queued") return "idle";
	if (run.waiting === null || run.waiting.reason === "retry") return "running";
	return USER_WAITS.has(run.waiting.reason) ? "attention" : "idle";
};

// The same for one step of the timeline.
export const stepTone = (state: StepRunState): WorktreeState => {
	switch (state) {
		case "running":
			return "running";
		case "waiting":
			return "attention";
		case "failed":
			return "error";
		case "succeeded":
			return "done";
		default:
			return "idle";
	}
};

const WAIT_LABELS: Record<WaitReason, string> = {
	ask: "Waiting on you",
	interrupted: "Interrupted",
	paused: "Paused",
	takenOver: "Taken over",
	checks: "Waiting for checks",
	run: "Running another workflow",
	time: "Waiting",
	event: "Waiting for an event",
	retry: "Retrying",
};

// What started the run, such as "Schedule" or "Event worktree.created".
export const triggerLabel = (run: WorkflowRun): string => {
	switch (run.trigger.kind) {
		case "manual":
			return "Started by you";
		case "agent":
			return "Started by an agent";
		case "schedule":
			return "Schedule";
		case "event":
			return `Event ${nameOf(run.trigger.event)}`;
		case "workflow":
			return "Started by another run";
		case "test":
			return `Test run from ${run.trigger.step}`;
	}
};

// The run's state in words, such as "Interrupted" or "Failed".
export const runStateLabel = (run: WorkflowRun): string => {
	if (run.waiting !== null) return WAIT_LABELS[run.waiting.reason];
	switch (run.state) {
		case "queued":
			return "Queued";
		case "running":
			return "Running";
		case "failed":
			return "Failed";
		case "succeeded":
			return "Succeeded";
		case "cancelled":
			return "Cancelled";
		default:
			return "Waiting";
	}
};

// The step the run is at, by its title, such as "Approve the plan".
export const currentTitle = (run: WorkflowRun): string | undefined => {
	if (run.current === null) return undefined;
	const steps = run.steps.filter(({ step }) => step === run.current);
	return steps.at(-1)?.title;
};

// What a card or Inbox row says the run is doing.
export const runLine = (run: WorkflowRun): string => {
	if (run.waiting?.ask) return run.waiting.ask.title;
	if (run.state === "failed") return run.error ?? "Failed";
	if (run.state === "succeeded") {
		return run.change === null ? "Done" : `#${run.change.number} green`;
	}
	if (run.state === "cancelled") return "Cancelled";
	if (run.state === "queued") return "Queued: starts when a slot frees up";
	const title = currentTitle(run);
	const waiting =
		run.waiting === null ? undefined : WAIT_LABELS[run.waiting.reason];
	return [title, waiting].filter((part) => part !== undefined).join(" · ");
};

// What a run is about, such as "PROJ-12 Fix the cache", else the workflow.
export const runSubject = (run: WorkflowRun): string =>
	run.subject.key === null
		? run.subject.title
		: `${run.subject.key} ${run.subject.title}`;

// A time span the way the timeline shows it: "12s", "4m", "1h 5m".
export const span = (ms: number): string => {
	const seconds = Math.max(0, Math.round(ms / 1000));
	if (seconds < 60) return `${seconds}s`;
	const minutes = Math.floor(seconds / 60);
	if (minutes < 60) return `${minutes}m`;
	const hours = Math.floor(minutes / 60);
	return minutes % 60 === 0 ? `${hours}h` : `${hours}h ${minutes % 60}m`;
};

// The step's duration, up to `now` while it goes on.
export const stepSpan = (
	step: { startedAt: number; endedAt: number | null },
	now: number,
): string => span((step.endedAt ?? now) - step.startedAt);

// How long the run has been in its current stage (or step, without stages).
export const timeInStage = (run: WorkflowRun, now: number): string => {
	if (run.endedAt !== null) return span(run.endedAt - run.startedAt);
	const stage = run.stage?.id ?? null;
	let since = now;
	for (const step of [...run.steps].reverse()) {
		if (step.stage !== stage) break;
		since = step.startedAt;
	}
	return span(now - since);
};

// Each stage of the run: done, the one it is in, or still to come.
export type StageMark = {
	id: string;
	title: string;
	mark: "done" | "now" | "next";
};

export const stageMarks = (run: WorkflowRun): StageMark[] => {
	const at =
		run.state === "succeeded"
			? run.stages.length
			: run.stages.findIndex(({ id }) => id === run.stage?.id);
	return run.stages.map(({ id, title }, index) => ({
		id,
		title,
		mark: at === -1 || index > at ? "next" : index < at ? "done" : "now",
	}));
};

// A column of the board, with its runs, newest first.
export type BoardColumn = {
	id: string;
	title: string;
	runs: WorkflowRun[];
};

// Whether the run is a branch of a parallel step: the board and the Run
// panel show its parent instead, where it shows as a step.
export const isBranch = (
	run: WorkflowRun,
	runs: readonly WorkflowRun[],
): boolean => {
	const { trigger } = run;
	if (trigger.kind !== "workflow") return false;
	const parent = runs.find(({ id }) => id === trigger.run);
	return parent?.definition.steps[trigger.step]?.type === "parallel";
};

// The runs the board and the Run panel show: all but parallel branches.
export const withoutBranches = (runs: readonly WorkflowRun[]): WorkflowRun[] =>
	runs.filter((run) => !isBranch(run, runs));

// Whether a finished run waits for the user to merge its change: it opened
// one and its worktree is still there.
const yoursToMerge = (
	run: WorkflowRun,
	worktrees: ReadonlySet<string>,
): boolean =>
	run.state === "succeeded" &&
	run.change !== null &&
	run.worktree !== null &&
	worktrees.has(run.worktree);

// The board of a workflow with stages: a column per stage, then Yours to
// merge. A run before its first stage is in the first column.
export const stageColumns = (
	workflow: Pick<WorkflowEntry, "id" | "stages">,
	runs: readonly WorkflowRun[],
	worktrees: ReadonlySet<string>,
): BoardColumn[] => {
	const own = withoutBranches(runs).filter(
		({ workflow: { id } }) => id === workflow.id,
	);
	const first = workflow.stages[0]?.id;
	return [
		...workflow.stages.map(({ id, title }) => ({
			id,
			title,
			runs: own.filter(
				(run) => isActive(run) && (run.stage?.id ?? first) === id,
			),
		})),
		mergeColumn(own, worktrees),
	];
};

const mergeColumn = (
	runs: readonly WorkflowRun[],
	worktrees: ReadonlySet<string>,
): BoardColumn => ({
	id: "merge",
	title: "Yours to merge",
	runs: runs.filter((run) => yoursToMerge(run, worktrees)),
});

// The board of All runs, or of a workflow without stages: by state.
export const stateColumns = (
	runs: readonly WorkflowRun[],
	worktrees: ReadonlySet<string>,
): BoardColumn[] => {
	const shown = withoutBranches(runs);
	const active = shown.filter(isActive);
	return [
		{
			id: "you",
			title: "Waiting on you",
			runs: active.filter((run) => run.state !== "failed" && needsYou(run)),
		},
		{
			id: "running",
			title: "Running",
			runs: active.filter((run) => !needsYou(run)),
		},
		{
			id: "failed",
			title: "Failed",
			runs: active.filter(({ state }) => state === "failed"),
		},
		mergeColumn(shown, worktrees),
	];
};

// The runs of a list filter: All, Waiting (on you), Failed, Succeeded or
// Cancelled.
export const RUN_FILTERS = [
	"all",
	"waiting",
	"failed",
	"succeeded",
	"cancelled",
] as const;
export type RunFilter = (typeof RUN_FILTERS)[number];

export const filterRuns = (
	runs: readonly WorkflowRun[],
	filter: RunFilter,
): WorkflowRun[] =>
	runs.filter((run) =>
		filter === "all"
			? true
			: filter === "waiting"
				? run.state === "waiting" && needsYou(run)
				: run.state === filter,
	);

// The history filters of the Runs list (docs/spec/10-workflows.md, The
// Workflows section): the state, the workflow (`scope:id`), the project,
// what started the run, and how many days back; "" and 0 for any.
export type RunQuery = {
	filter: RunFilter;
	workflow: string;
	project: string;
	trigger: RunTrigger["kind"] | "";
	days: number;
};

export const ANY_RUN: RunQuery = {
	filter: "all",
	workflow: "",
	project: "",
	trigger: "",
	days: 0,
};

export const workflowKey = (run: WorkflowRun) =>
	`${run.workflow.scope}:${run.workflow.id}`;

const DAY_MS = 86_400_000;

export const queryRuns = (
	runs: readonly WorkflowRun[],
	query: RunQuery,
	now: number,
): WorkflowRun[] =>
	filterRuns(runs, query.filter).filter(
		(run) =>
			(query.workflow === "" || workflowKey(run) === query.workflow) &&
			(query.project === "" || run.project === query.project) &&
			(query.trigger === "" || run.trigger.kind === query.trigger) &&
			(query.days === 0 || run.startedAt >= now - query.days * DAY_MS),
	);

// What the filters offer: states, what started a run, ages, and the
// workflows the runs are of, by name.
export const STATE_OPTIONS = [
	{ value: "all", label: "Any state" },
	{ value: "waiting", label: "Waiting on you" },
	{ value: "failed", label: "Failed" },
	{ value: "succeeded", label: "Succeeded" },
	{ value: "cancelled", label: "Cancelled" },
] as const satisfies readonly { value: RunFilter; label: string }[];

export const TRIGGER_OPTIONS = [
	{ value: "", label: "Any start" },
	{ value: "manual", label: "By you" },
	{ value: "agent", label: "By an agent" },
	{ value: "schedule", label: "Schedule" },
	{ value: "event", label: "Event" },
	{ value: "workflow", label: "Another run" },
	{ value: "test", label: "Test run" },
] as const satisfies readonly { value: RunQuery["trigger"]; label: string }[];

export const AGE_OPTIONS = [
	{ value: "0", label: "Any time" },
	{ value: "1", label: "Today" },
	{ value: "7", label: "7 days" },
	{ value: "30", label: "30 days" },
];

// The option whose value is `value`, typed as the options are.
export const optionValue = <T extends string>(
	options: readonly { value: T }[],
	value: string,
): T | undefined => options.find((option) => option.value === value)?.value;

export const runWorkflows = (
	runs: readonly WorkflowRun[],
): { value: string; label: string }[] =>
	[...new Map(runs.map((run) => [workflowKey(run), run.workflow.name]))]
		.map(([value, label]) => ({ value, label }))
		.sort((a, b) => a.label.localeCompare(b.label));

// The Inbox: what waits on the user across projects, oldest first.
export const inbox = (runs: readonly WorkflowRun[]): WorkflowRun[] =>
	runs.filter(needsYou).sort((a, b) => a.startedAt - b.startedAt);

// The button a waiting card carries: its Ask's title, or what ends the wait.
export const cardAction = (run: WorkflowRun): string | undefined => {
	if (run.state === "failed") return "Retry step";
	switch (run.waiting?.reason) {
		case "ask":
			return run.waiting.ask?.approve ? "Review" : "Answer";
		case "interrupted":
			return "Retry step";
		case "paused":
		case "takenOver":
			return "Resume";
		default:
			return undefined;
	}
};

// The workflows grouped as the drawer lists them: App, then each project.
export const groupWorkflows = (
	workflows: readonly WorkflowEntry[],
	projectName: (id: string) => string,
): { title: string; workflows: WorkflowEntry[] }[] => {
	const groups = new Map<string, WorkflowEntry[]>();
	for (const workflow of workflows) {
		const title =
			workflow.project === null ? "App" : projectName(workflow.project);
		groups.set(title, [...(groups.get(title) ?? []), workflow]);
	}
	return [...groups].map(([title, listed]) => ({ title, workflows: listed }));
};

// The step the run stopped at, which the user may change for this run only
// (Edit and continue): it failed or waits, but not for runs it started.
export const editableStep = (run: WorkflowRun): WorkflowStep | undefined => {
	const editable =
		run.state === "failed" ||
		(run.state === "waiting" && run.waiting?.reason !== "run");
	return editable && run.current !== null
		? run.definition.steps[run.current]
		: undefined;
};

// What a run's agents used.
export type RunUsage = {
	inputTokens: number;
	outputTokens: number;
	agentMs: number;
};

// A run's agent use in short, such as "12.4k tokens · 3m agent time".
export const usageLine = (usage: RunUsage): string => {
	const tokens = usage.inputTokens + usage.outputTokens;
	if (tokens === 0 && usage.agentMs === 0) return "";
	const count =
		tokens >= 1000 ? `${(tokens / 1000).toFixed(1)}k` : String(tokens);
	return `${count} tokens · ${span(usage.agentMs)} agent time`;
};

// What a step's value looks like in the detail: text as it is, the rest as
// JSON.
export const showValue = (value: unknown): string =>
	typeof value === "string" ? value : JSON.stringify(value, null, 2);

// The latest output of a step in the run; null while it has none.
export const stepOutput = (
	run: WorkflowRun,
	step: string,
): Record<string, unknown> | null =>
	run.steps.findLast((one) => one.step === step)?.output ?? null;

// What an Ask shows beside its form (docs/spec/10-workflows.md, Asks): a
// pointer to the worktree for its changes and chat, a step's output, or a
// plugin's view of it.
export type Shown =
	| { kind: "worktree"; what: string }
	| { kind: "output"; step: string; title: string; text: string }
	| {
			kind: "view";
			view: string;
			step: string;
			output: Record<string, unknown> | null;
	  };

export const askShown = (
	run: WorkflowRun,
	show: readonly AskShow[],
): Shown[] => {
	const inWorktree = show.flatMap((one) =>
		one === "changes" ? ["changes"] : one === "chat" ? ["chat"] : [],
	);
	const titleOf = (step: string) =>
		run.steps.findLast((one) => one.step === step)?.title ??
		run.definition.steps[step]?.title ??
		step;
	return [
		...(inWorktree.length === 0
			? []
			: [{ kind: "worktree" as const, what: inWorktree.join(" and ") }]),
		...show.flatMap((one): Shown[] => {
			if (typeof one !== "object") return [];
			const output = stepOutput(run, one.step);
			if ("view" in one) {
				return [{ kind: "view", view: one.view, step: one.step, output }];
			}
			return [
				{
					kind: "output",
					step: one.step,
					title: titleOf(one.step),
					text: output === null ? "No output yet" : showValue(output),
				},
			];
		}),
	];
};

// What the user can do to a run as it stands (docs/spec/10-workflows.md,
// Stepping in and failures), the main one first.
export const runActions = (
	run: WorkflowRun,
): { action: RunAction; label: string }[] => {
	const retry = { action: "retry", label: "Retry step" } as const;
	const markDone = { action: "markDone", label: "Mark done" } as const;
	const skip = { action: "skip", label: "Skip step" } as const;
	const takeOver = { action: "takeOver", label: "Take over" } as const;
	const resume = { action: "resume", label: "Resume" } as const;
	const cancel = { action: "cancel", label: "Cancel run" } as const;
	if (run.state === "failed") return [retry, markDone, skip, takeOver, cancel];
	if (run.state === "queued") return [cancel];
	if (run.state === "running") {
		return [
			run.pauseRequested
				? { action: "unpause", label: "Don't pause" }
				: { action: "pause", label: "Pause after step" },
			takeOver,
			cancel,
		];
	}
	switch (run.waiting?.reason) {
		case "interrupted":
			return [retry, markDone, skip, cancel];
		case "paused":
		case "takenOver":
			return [resume, skip, cancel];
		case "ask":
		case "checks":
		case "time":
		case "event":
			return [skip, takeOver, cancel];
		case "retry":
			return [retry, skip, cancel];
		case "run":
			return [cancel];
		default:
			return [];
	}
};
