import {
	type WorkflowDefinition,
	workflowDefinition,
} from "@yaa/contracts/workflow";
import type { WorkflowRun } from "@yaa/contracts/workflow-run";
import { describe, expect, it } from "vitest";
import { pluginPick } from "../editing.ts";
import { workflowGraph } from "../graph.ts";
import {
	ANY_RUN,
	askShown,
	cardAction,
	editableStep,
	filterRuns,
	inbox,
	needsYou,
	queryRuns,
	type RunQuery,
	runActions,
	runLine,
	runTone,
	runWorkflows,
	span,
	stageColumns,
	stageMarks,
	stateColumns,
	timeInStage,
	usageLine,
	withoutBranches,
} from "../runs.ts";

const definition: WorkflowDefinition = workflowDefinition.parse({
	id: "pick",
	name: "Pick up an issue",
	stages: [
		{ id: "plan", title: "Plan" },
		{ id: "build", title: "Build" },
	],
	start: "plan",
	steps: {
		plan: {
			type: "approve",
			stage: "plan",
			with: { title: "Approve the plan" },
			next: { approved: "build", rejected: "plan2" },
		},
		plan2: { type: "notify", with: { title: "Again" } },
		build: { type: "shell", stage: "build", with: { command: "make" } },
	},
});

const run = (over: Partial<WorkflowRun> = {}): WorkflowRun => ({
	id: "r1",
	workflow: { id: "pick", name: "Pick up an issue", scope: "project" },
	project: "p",
	worktree: "w1",
	subject: { key: "PROJ-1", title: "Fix it" },
	state: "running",
	waiting: null,
	trigger: { kind: "manual" },
	guard: null,
	current: "build",
	stage: { id: "build", title: "Build" },
	stages: definition.stages,
	round: null,
	error: null,
	pauseRequested: false,
	steps: [
		{
			step: "plan",
			type: "approve",
			title: "Approve the plan",
			stage: "plan",
			state: "succeeded",
			rounds: [],
			attempt: 1,
			startedAt: 0,
			endedAt: 60_000,
			output: null,
			error: null,
			log: "",
			marked: false,
		},
		{
			step: "build",
			type: "shell",
			title: "build",
			stage: "build",
			state: "running",
			rounds: [],
			attempt: 1,
			startedAt: 60_000,
			endedAt: null,
			output: null,
			error: null,
			log: "",
			marked: false,
		},
	],
	chats: {},
	startedAt: 0,
	endedAt: null,
	definition,
	definitionChanged: false,
	change: null,
	...over,
});

const asking = run({
	id: "r2",
	state: "waiting",
	current: "plan",
	stage: { id: "plan", title: "Plan" },
	waiting: {
		reason: "ask",
		step: "plan",
		ask: {
			title: "Approve the plan",
			body: "",
			fields: [],
			show: [],
			approve: true,
		},
		child: null,
		children: [],
		until: null,
	},
});
const failed = run({ id: "r3", state: "failed", error: "make: no rule" });
const checks = run({
	id: "r4",
	state: "waiting",
	waiting: {
		reason: "checks",
		step: "build",
		ask: null,
		child: null,
		children: [],
		until: null,
	},
});
const merged = run({
	id: "r5",
	state: "succeeded",
	endedAt: 120_000,
	change: { number: 12, url: "https://example.com/12" },
});

describe("run states", () => {
	it("tells what waits on the user and in which colour", () => {
		expect([run(), asking, failed, checks, merged].map(needsYou)).toEqual([
			false,
			true,
			true,
			false,
			false,
		]);
		expect([run(), asking, failed, checks, merged].map(runTone)).toEqual([
			"running",
			"attention",
			"error",
			"idle",
			"done",
		]);
	});

	it("says what the run is doing and what its card offers", () => {
		expect(runLine(asking)).toBe("Approve the plan");
		expect(runLine(failed)).toBe("make: no rule");
		expect(runLine(checks)).toBe("build · Waiting for checks");
		expect(runLine(merged)).toBe("#12 green");
		expect(cardAction(asking)).toBe("Review");
		expect(cardAction(failed)).toBe("Retry step");
		expect(cardAction(checks)).toBeUndefined();
	});

	it("offers what can be done to the run", () => {
		const labels = (of: WorkflowRun) =>
			runActions(of).map(({ action }) => action);
		expect(labels(run())).toEqual(["pause", "takeOver", "cancel"]);
		expect(labels(run({ pauseRequested: true }))[0]).toBe("unpause");
		expect(labels(failed)).toEqual([
			"retry",
			"markDone",
			"skip",
			"takeOver",
			"cancel",
		]);
		expect(labels(asking)).toEqual(["skip", "takeOver", "cancel"]);
		expect(labels(merged)).toEqual([]);
	});

	it("counts time in the stage and marks the stages", () => {
		expect(timeInStage(run(), 180_000)).toBe("2m");
		expect(stageMarks(run()).map(({ mark }) => mark)).toEqual(["done", "now"]);
		expect(stageMarks(merged).map(({ mark }) => mark)).toEqual([
			"done",
			"done",
		]);
		expect([5_000, 125_000, 3_600_000, 3_900_000].map(span)).toEqual([
			"5s",
			"2m",
			"1h",
			"1h 5m",
		]);
	});
});

describe("the board", () => {
	const all = [run(), asking, failed, checks, merged];
	const worktrees = new Set(["w1"]);

	it("puts a workflow's runs in its stages, then Yours to merge", () => {
		const columns = stageColumns(
			{ id: "pick", stages: definition.stages },
			all,
			worktrees,
		);
		expect(
			columns.map(({ title, runs }) => [title, runs.map(({ id }) => id)]),
		).toEqual([
			["Plan", ["r2"]],
			["Build", ["r1", "r3", "r4"]],
			["Yours to merge", ["r5"]],
		]);
		expect(
			stageColumns(
				{ id: "pick", stages: definition.stages },
				all,
				new Set(),
			).at(-1)?.runs,
		).toEqual([]);
	});

	it("puts All runs in columns by state", () => {
		expect(
			stateColumns(all, worktrees).map(({ runs }) => runs.map(({ id }) => id)),
		).toEqual([["r2"], ["r1", "r4"], ["r3"], ["r5"]]);
	});

	it("filters the list and fills the Inbox", () => {
		expect(filterRuns(all, "waiting").map(({ id }) => id)).toEqual(["r2"]);
		expect(filterRuns(all, "failed").map(({ id }) => id)).toEqual(["r3"]);
		expect(filterRuns(all, "succeeded").map(({ id }) => id)).toEqual(["r5"]);
		expect(inbox(all).map(({ id }) => id)).toEqual(["r2", "r3"]);
	});
});

describe("history", () => {
	const day = 86_400_000;
	const older = run({
		id: "old",
		project: "q",
		startedAt: 0,
		trigger: { kind: "schedule", at: 0 },
		workflow: { id: "nightly", name: "Nightly", scope: "app" },
	});
	const recent = run({ id: "new", startedAt: 9 * day });
	const both = [older, recent];
	const ids = (query: Partial<RunQuery>) =>
		queryRuns(both, { ...ANY_RUN, ...query }, 10 * day).map(({ id }) => id);

	it("filters runs by workflow, project, start and age", () => {
		expect(ids({})).toEqual(["old", "new"]);
		expect(ids({ workflow: "app:nightly" })).toEqual(["old"]);
		expect(ids({ project: "p" })).toEqual(["new"]);
		expect(ids({ trigger: "schedule" })).toEqual(["old"]);
		expect(ids({ days: 7 })).toEqual(["new"]);
		expect(runWorkflows(both).map(({ label }) => label)).toEqual([
			"Nightly",
			"Pick up an issue",
		]);
	});

	it("leaves parallel branches off the board, shown by their parent", () => {
		const parallel = workflowDefinition.parse({
			id: "par",
			name: "Par",
			start: "split",
			steps: {
				split: { type: "parallel", with: { branches: ["a", "b"] } },
				a: { type: "notify", with: { title: "A" } },
				b: { type: "notify", with: { title: "B" } },
			},
		});
		const parent = run({ id: "parent", definition: parallel });
		const branch = run({
			id: "branch",
			trigger: { kind: "workflow", run: "parent", step: "split" },
		});
		const child = run({
			id: "child",
			trigger: { kind: "workflow", run: "r1", step: "build" },
		});
		expect(
			withoutBranches([parent, branch, child, run()]).map(({ id }) => id),
		).toEqual(["parent", "child", "r1"]);
	});

	it("lets the stopped step be edited, and sums agent use", () => {
		expect(editableStep(failed)).toMatchObject({ type: "shell" });
		expect(editableStep(run())).toBeUndefined();
		expect(usageLine({ inputTokens: 0, outputTokens: 0, agentMs: 0 })).toBe("");
		expect(
			usageLine({ inputTokens: 9000, outputTokens: 3400, agentMs: 180_000 }),
		).toBe("12.4k tokens · 3m agent time");
	});
});

describe("the graph", () => {
	it("lays steps out in layers from the start", () => {
		const graph = workflowGraph(definition);
		expect(graph.nodes.map(({ id, layer, row }) => [id, layer, row])).toEqual([
			["plan", 0, 0],
			["plan2", 1, 0],
			["build", 1, 1],
		]);
		expect(graph.edges).toEqual([
			{ from: "plan", to: "build", label: "approved", body: false },
			{ from: "plan", to: "plan2", label: "rejected", body: false },
		]);
		expect([graph.layers, graph.rows]).toEqual([2, 2]);
	});
});

describe("plugins in runs and the editor", () => {
	it("says what an Ask shows: the worktree, a step's output, a plugin's view", () => {
		const done = run();
		const withOutput = run({
			steps: done.steps.map((step) =>
				step.step === "plan" ? { ...step, output: { approved: true } } : step,
			),
		});
		expect(
			askShown(withOutput, [
				"changes",
				"chat",
				{ step: "plan" },
				{ view: "hello.card", step: "build" },
			]),
		).toEqual([
			{ kind: "worktree", what: "changes and chat" },
			{
				kind: "output",
				step: "plan",
				title: "Approve the plan",
				text: '{\n  "approved": true\n}',
			},
			{ kind: "view", view: "hello.card", step: "build", output: null },
		]);
	});

	it("adds a plugin step with its required settings filled in", () => {
		expect(
			pluginPick({
				id: "hello.shout",
				title: "Shout",
				description: "",
				settings: {
					text: { type: "text", label: "Text" },
					times: { type: "number", label: "Times", default: 1 },
					tone: { type: "choice", label: "Tone", options: ["loud"] },
				},
				outputs: {},
			}),
		).toEqual({
			type: "plugin",
			uses: "hello.shout",
			with: { text: "", tone: "loud" },
		});
	});
});
