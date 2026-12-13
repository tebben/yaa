import {
	type WorkflowDefinition,
	workflowDefinition,
} from "@yaa/contracts/workflow";
import { describe, expect, it } from "vitest";
import {
	addStep,
	connect,
	graphChange,
	outline,
	placeStep,
	portsOf,
	removeStep,
	renameStep,
	setInside,
	tidy,
} from "../editing.ts";
import { canvasEdges, layoutSteps } from "../layout.ts";
import { settingsFields, withSetting } from "../step-fields.ts";

const workflow = (): WorkflowDefinition =>
	workflowDefinition.parse({
		id: "flow",
		name: "Flow",
		inputs: {
			issue: { type: "issue", title: "Issue" },
			agent: {
				type: "agent",
				title: "Agent",
				default: { provider: "fake", permissionMode: "risky" },
			},
		},
		start: "make",
		steps: {
			make: { type: "worktree.create", with: { from: "issue" }, next: "ok" },
			ok: {
				type: "approve",
				with: { title: "Go?", show: [{ step: "make" }] },
				next: { approved: "loop", rejected: "tell" },
			},
			loop: {
				type: "repeat",
				with: {
					body: "check",
					until: { path: "steps.check.ok", op: "truthy" },
					limit: 3,
				},
				next: "tell",
			},
			check: { type: "shell", with: { command: "pnpm check" }, next: "fix" },
			fix: { type: "agent.prompt", with: { agent: "agent", prompt: "Fix" } },
			tell: { type: "notify", with: { title: "Done" } },
		},
	});

describe("editing a workflow", () => {
	it("adds a step between a port and the step it led to", () => {
		const { definition, id } = addStep(
			workflow(),
			{ type: "shell" },
			{
				step: "make",
				port: "next",
			},
		);
		expect(id).toBe("shell");
		expect(definition.steps["make"]?.next).toBe("shell");
		expect(definition.steps["shell"]?.next).toBe("ok");
		expect(addStep(definition, { type: "shell" }, null).id).toBe("shell-2");
		const plain = workflow();
		const make = plain.steps["make"];
		if (make === undefined) throw new Error();
		const staged = {
			...plain,
			steps: { ...plain.steps, make: { ...make, stage: "plan" } },
		};
		const after = addStep(
			staged,
			{ type: "notify" },
			{ step: "make", port: "next" },
		);
		expect(after.definition.steps["notify"]?.stage).toBe("plan");
	});

	it("starts an empty workflow at its first step, naming its inputs", () => {
		const empty = { ...workflow(), steps: {}, start: "none" };
		const { definition, id } = addStep(empty, { type: "agent.prompt" }, null);
		expect(definition.start).toBe(id);
		expect(definition.steps[id]).toMatchObject({ with: { agent: "agent" } });
	});

	it("refuses a link back to an earlier step", () => {
		expect(() =>
			connect(workflow(), { step: "tell", port: "next" }, "make"),
		).toThrow(/loop back/);
		const linked = connect(workflow(), { step: "ok", port: "rejected" }, null);
		expect(linked.steps["ok"]?.next).toEqual({ approved: "loop" });
	});

	it("removes a step, leading what led to it on to its next step", () => {
		const removed = removeStep(workflow(), "make");
		expect(removed.start).toBe("ok");
		expect(removed.steps["ok"]).toMatchObject({ with: { show: [] } });
		const body = removeStep(workflow(), "check");
		expect(body.steps["loop"]).toMatchObject({ with: { body: "fix" } });
	});

	it("renames a step and every reference to it", () => {
		const renamed = renameStep(workflow(), "loop", "until-green");
		expect(renamed.steps["ok"]?.next).toEqual({
			approved: "until-green",
			rejected: "tell",
		});
		expect(Object.keys(renamed.steps)[2]).toBe("until-green");
		expect(() => renameStep(workflow(), "loop", "tell")).toThrow(/already/);
		expect(() => renameStep(workflow(), "loop", "two words")).toThrow();
	});

	it("lists the steps as a run goes, ports and bodies nested", () => {
		const rows = outline(workflow()).map((row) =>
			row.kind === "step"
				? `${row.depth}:${row.id}`
				: `${row.depth}:[${row.label}]`,
		);
		expect(rows).toEqual([
			"0:make",
			"0:ok",
			"1:[approved]",
			"1:loop",
			"2:check",
			"2:fix",
			"1:tell",
			"1:[rejected]",
		]);
	});

	it("tells added, removed and changed steps, not moved ones", () => {
		const before = workflow();
		const moved = placeStep(before, "make", { x: 10.4, y: 20 });
		expect(moved.steps["make"]?.at).toEqual({ x: 10, y: 20 });
		const after = addStep(
			removeStep(moved, "tell"),
			{ type: "notify" },
			null,
		).definition;
		expect(graphChange(before, after)).toEqual({
			added: ["notify"],
			removed: ["tell"],
			changed: ["ok", "loop"],
			workflow: false,
		});
		expect(tidy(moved).steps["make"]?.at).toBeUndefined();
	});
});

describe("the canvas", () => {
	it("draws a body's end back to its repeat, and keeps dragged steps", () => {
		const edges = canvasEdges(workflow());
		expect(edges.filter(({ kind }) => kind !== "port")).toEqual([
			{
				id: "loop:body:check",
				from: "loop",
				to: "check",
				port: "body",
				kind: "body",
			},
			{
				id: "fix:again:loop",
				from: "fix",
				to: "loop",
				port: "again",
				kind: "again",
			},
		]);
		const placed = layoutSteps(placeStep(workflow(), "tell", { x: 5, y: 6 }));
		expect(placed.get("tell")).toEqual({ x: 5, y: 6 });
		const make = placed.get("make");
		const ok = placed.get("ok");
		expect(make && ok && make.y < ok.y).toBe(true);
	});
});

describe("flow steps", () => {
	const split = () => {
		const added = addStep(workflow(), { type: "parallel" }, null).definition;
		return setInside(
			setInside(
				{
					...added,
					steps: {
						...added.steps,
						parallel: {
							type: "parallel",
							with: { branches: ["check"] },
						},
					},
				},
				"parallel",
				"tell",
			),
			"parallel",
			"tell",
		);
	};

	it("adds a parallel step's branches once, and drops a removed one", () => {
		const definition = split();
		expect(definition.steps["parallel"]).toMatchObject({
			with: { branches: ["check", "tell"] },
		});
		expect(
			canvasEdges(definition)
				.filter(({ from, kind }) => from === "parallel" && kind === "body")
				.map(({ to }) => to),
		).toEqual(["check", "tell"]);
		expect(removeStep(definition, "tell").steps["parallel"]).toMatchObject({
			with: { branches: ["check"] },
		});
	});

	it("nests a parallel step's branches in the outline", () => {
		const rows = outline({ ...split(), start: "parallel" });
		expect(rows.slice(0, 3)).toEqual([
			{ kind: "step", id: "parallel", depth: 0, number: 1 },
			{ kind: "port", label: "branch", depth: 1, from: "parallel" },
			{ kind: "step", id: "check", depth: 1, number: 2 },
		]);
	});

	it("gives a switch a port per case and default", () => {
		const { definition, id } = addStep(workflow(), { type: "switch" }, null);
		const step = definition.steps[id];
		if (step === undefined) throw new Error("The switch was not added");
		expect(portsOf(step).map(({ port }) => port)).toEqual(["yes", "default"]);
	});
});

// No plugin is loaded.
const NONE = { steps: [], events: [], views: [] };

describe("step settings", () => {
	it("reads the form from the step's schema", () => {
		const fields = settingsFields(workflow(), { type: "shell" }, NONE);
		expect(fields.map(({ key, kind }) => `${key}:${kind}`)).toEqual([
			"command:text",
			"output:choice",
			"allowFailure:boolean",
			"timeoutMinutes:number",
		]);
		const agent = settingsFields(workflow(), { type: "agent.prompt" }, NONE)[0];
		expect(agent).toMatchObject({
			key: "agent",
			kind: "name",
			options: ["agent"],
		});
		expect(
			settingsFields(workflow(), { type: "if" }, NONE).map(({ kind }) => kind),
		).toEqual(["json"]);
	});

	it("checks a changed setting against the schema", () => {
		const shell = workflow().steps["check"];
		const fields = settingsFields(workflow(), { type: "shell" }, NONE);
		const timeout = fields.find(({ key }) => key === "timeoutMinutes");
		if (shell === undefined || timeout === undefined) throw new Error();
		expect(withSetting(shell, timeout, 500, NONE)).toHaveProperty("problem");
		expect(withSetting(shell, timeout, 5, NONE)).toMatchObject({
			with: { timeoutMinutes: 5 },
		});
	});
});
