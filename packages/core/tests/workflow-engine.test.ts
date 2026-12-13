import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { WorkflowDefinitionIn } from "@yaa/contracts/workflow";
import type { WorkflowRun } from "@yaa/contracts/workflow-run";
import { describe, expect, it, vi } from "vitest";
import { createEventBus } from "../events.ts";
import { localMachine } from "../machine.ts";
import { openDatabase } from "../storage.ts";
import {
	createTriggers,
	createWorkflowArmingStore,
	createWorkflowRunStore,
	createWorkflows,
	type WorkflowPorts,
} from "../workflows.ts";

const noLog = {
	info: () => {},
	warn: () => {},
	error: () => {},
	debug: () => {},
	forWorktree: () => noLog,
};

// The steps here are Asks and child runs, which use no port but projects.
const unused = (): never => {
	throw new Error("Not used in these tests");
};

const asking = (
	id: string,
	more: Partial<WorkflowDefinitionIn> = {},
): WorkflowDefinitionIn => ({
	id,
	name: id,
	start: "go",
	steps: { go: { type: "ask", with: { title: "Go?" } } },
	...more,
});

// An engine over a project folder holding the workflows.
const setup = (
	files: WorkflowDefinitionIn[],
	options: { maxTriggeredRuns?: number } = {},
) => {
	const dir = mkdtempSync(join(tmpdir(), "yaa-workflows-"));
	mkdirSync(join(dir, ".yaa", "workflows"), { recursive: true });
	const write = (definition: WorkflowDefinitionIn) =>
		writeFileSync(
			join(dir, ".yaa", "workflows", `${definition.id}.json`),
			JSON.stringify(definition),
		);
	files.forEach(write);
	const db = openDatabase(":memory:");
	db.exec(
		`INSERT INTO projects VALUES ('p', '${dir}', 'demo', 'main', 0, NULL)`,
	);
	const project = {
		id: "p",
		name: "demo",
		path: dir,
		defaultBranch: "main",
		worktrees: [
			{ id: "w0", branch: "main", path: dir, index: 0, archived: false },
		],
	};
	const ports: WorkflowPorts = {
		projects: () => [project],
		createWorktree: unused,
		createWorktreeFromRef: unused,
		setupDone: unused,
		branchName: unused,
		agents: {
			start: unused,
			prompt: unused,
			cancel: unused,
			provider: unused,
			events: unused,
			setPermissionMode: unused,
		},
		reviews: {
			get: unused,
			prepare: unused,
			start: unused,
			fix: unused,
			rereview: unused,
			findings: unused,
		},
		git: { changed: unused, commitAll: unused, push: unused, head: unused },
		sourceControl: {
			request: unused,
			create: unused,
			jobLog: unused,
			issue: unused,
			comment: unused,
			assigned: unused,
			move: unused,
			refresh: unused,
		},
		knowledge: { search: unused, ingest: unused, remember: unused },
		shell: unused,
		notify: unused,
	};
	const runs = new Map<string, WorkflowRun>();
	const workflows = createWorkflows({
		store: createWorkflowRunStore(db),
		ports,
		appDir: join(dir, "app-workflows"),
		appFiles: localMachine.files,
		filesAt: () => localMachine.files,
		record: () => {},
		changed: (run) => runs.set(run.id, run),
		listChanged: () => {},
		historyDays: () => 90,
		maxTriggeredRuns: () => options.maxTriggeredRuns ?? 2,
		log: noLog,
	});
	return { workflows, runs, db, write, project };
};

const until = (check: () => void) => vi.waitFor(check, { timeout: 2000 });

const event = {
	type: "kb.source.synced",
	project: "p",
	space: "project:p",
	source: 1,
	queued: 0,
} as const;

describe("workflow engine", () => {
	it("queues triggered runs past the workflow's concurrency and starts them as slots free", async () => {
		const { workflows, runs } = setup([asking("tick")]);
		const definition = (await workflows.list("p"))[0]?.definition;
		if (definition === null || definition === undefined) throw new Error();
		const start = () =>
			workflows.startTriggered({
				project: "p",
				scope: "project",
				definition,
				inputs: {},
				trigger: { kind: "event", event },
				guard: { pushWithoutAsking: false },
			});
		const first = await start();
		const second = await start();
		expect(first.queued).toBe(false);
		expect(second.queued).toBe(true);
		await until(() => expect(runs.get(first.run)?.state).toBe("waiting"));
		expect(runs.get(second.run)?.state).toBe("queued");
		expect(() => workflows.act(second.run, "retry", undefined)).toThrow(
			/queued/,
		);
		workflows.answer(first.run, "go", {}, undefined, undefined);
		await until(() => expect(runs.get(second.run)?.state).toBe("waiting"));
		expect(runs.get(first.run)?.state).toBe("succeeded");
	});

	it("holds triggered runs to the project's limit, but never a run a person starts", async () => {
		const { workflows, runs } = setup([asking("a", { concurrency: 5 })], {
			maxTriggeredRuns: 1,
		});
		const definition = (await workflows.list("p"))[0]?.definition;
		if (definition === null || definition === undefined) throw new Error();
		const triggered = () =>
			workflows.startTriggered({
				project: "p",
				scope: "project",
				definition,
				inputs: {},
				trigger: { kind: "schedule", at: 1 },
				guard: { pushWithoutAsking: false },
			});
		await triggered();
		expect((await triggered()).queued).toBe(true);
		const manual = await workflows.start({
			project: "p",
			scope: "project",
			workflow: "a",
			inputs: {},
		});
		await until(() => expect(runs.get(manual)?.state).toBe("waiting"));
	});

	it("waits for a child run, and goes on when it succeeds", async () => {
		const { workflows, runs } = setup([
			asking("child"),
			{
				id: "parent",
				name: "Parent",
				start: "call",
				steps: {
					call: {
						type: "workflow.run",
						with: { workflow: "child" },
					},
				},
			},
		]);
		const parent = await workflows.start({
			project: "p",
			scope: "project",
			workflow: "parent",
			inputs: {},
		});
		await until(() => expect(runs.get(parent)?.waiting?.reason).toBe("run"));
		const child = runs.get(parent)?.waiting?.child;
		if (child === null || child === undefined) throw new Error();
		await until(() => expect(runs.get(child)?.state).toBe("waiting"));
		expect(runs.get(child)?.trigger).toEqual({
			kind: "workflow",
			run: parent,
			step: "call",
		});
		workflows.answer(child, "go", {}, undefined, undefined);
		await until(() => expect(runs.get(parent)?.state).toBe("succeeded"));
	});

	it("fails the parent's step when its child is cancelled, and cancels the child with the parent", async () => {
		const { workflows, runs } = setup([
			asking("child"),
			{
				id: "parent",
				name: "Parent",
				start: "call",
				steps: {
					call: { type: "workflow.run", with: { workflow: "child" } },
				},
			},
		]);
		const start = () =>
			workflows.start({
				project: "p",
				scope: "project",
				workflow: "parent",
				inputs: {},
			});
		const childOf = async (parent: string) => {
			await until(() => expect(runs.get(parent)?.waiting?.child).toBeTruthy());
			const child = runs.get(parent)?.waiting?.child ?? "";
			await until(() => expect(runs.get(child)?.state).toBe("waiting"));
			return child;
		};
		const one = await start();
		workflows.act(await childOf(one), "cancel", undefined);
		await until(() => expect(runs.get(one)?.state).toBe("failed"));
		const two = await start();
		const child = await childOf(two);
		workflows.act(two, "cancel", undefined);
		expect(runs.get(child)?.state).toBe("cancelled");
	});
});

describe("editing", () => {
	const twoAsks: WorkflowDefinitionIn = {
		id: "two",
		name: "Two",
		start: "first",
		steps: {
			first: {
				type: "ask",
				with: {
					title: "Name?",
					fields: [{ id: "name", type: "text", label: "Name" }],
				},
				next: "second",
			},
			second: { type: "ask", with: { title: "Hi {{ steps.first.name }}" } },
		},
	};

	it("test-runs from a step with the latest run's outputs", async () => {
		const { workflows, runs } = setup([twoAsks]);
		const test = () =>
			workflows.testRun({
				project: "p",
				scope: "project",
				workflow: "two",
				step: "second",
			});
		await expect(test()).rejects.toThrow(/Run the workflow once first/);
		const first = await workflows.start({
			project: "p",
			scope: "project",
			workflow: "two",
			inputs: {},
		});
		await until(() => expect(runs.get(first)?.waiting?.step).toBe("first"));
		await expect(test()).rejects.toThrow(/still going/);
		workflows.answer(first, "first", { name: "Ada" }, undefined, undefined);
		await until(() => expect(runs.get(first)?.waiting?.step).toBe("second"));
		workflows.answer(first, "second", {}, undefined, undefined);
		await until(() => expect(runs.get(first)?.state).toBe("succeeded"));
		const again = await test();
		await until(() =>
			expect(runs.get(again)?.waiting?.ask?.title).toBe("Hi Ada"),
		);
		expect(runs.get(again)?.trigger).toEqual({
			kind: "test",
			run: first,
			step: "second",
		});
		expect(runs.get(again)?.steps.map(({ step }) => step)).toEqual(["second"]);
	});

	it("saves over the file only what fits the schema, keeping its id", async () => {
		const { workflows } = setup([twoAsks]);
		const save = (definition: unknown, workflow = "two") =>
			workflows.save({
				scope: "project",
				project: "p",
				workflow,
				draft: false,
				definition,
			});
		await expect(save({ ...twoAsks, start: 3 })).rejects.toThrow(
			/does not fit the schema/,
		);
		await expect(save(twoAsks, "other")).rejects.toThrow(/must stay other/);
		await save({ ...twoAsks, name: "Renamed", start: "missing" });
		const [entry] = await workflows.list("p");
		expect(entry?.name).toBe("Renamed");
		expect(entry?.errors.length).toBeGreaterThan(0);
	});
});

describe("triggers", () => {
	const setupTriggers = (files: WorkflowDefinitionIn[]) => {
		const engine = setup(files);
		const bus = createEventBus({ changed: () => {}, failed: () => {} });
		const triggers = createTriggers({
			workflows: engine.workflows,
			store: createWorkflowArmingStore(engine.db),
			bus,
			projects: () => [engine.project],
			assigned: async () => [],
			changed: () => {},
			log: noLog,
		});
		return { ...engine, bus, triggers };
	};
	const onSync = asking("on-sync", {
		triggers: [{ type: "event", event: "kb.source.synced" }],
	});

	it("starts a run on an event only once armed, and disarms when the file changes", async () => {
		const { triggers, bus, write } = setupTriggers([onSync]);
		bus.publish(event);
		await until(() => expect(bus.recent()).toHaveLength(1));
		expect(bus.recent()[0]?.outcomes).toEqual([]);
		await triggers.arm({
			project: "p",
			scope: "project",
			workflow: "on-sync",
			armed: true,
			pushWithoutAsking: false,
		});
		bus.publish(event);
		await until(() => expect(bus.recent()[0]?.outcomes).toHaveLength(1));
		expect(bus.recent()[0]?.outcomes[0]?.run).toBeTruthy();
		write({ ...onSync, name: "Changed" });
		bus.publish(event);
		await until(() =>
			expect(bus.recent()[0]?.outcomes[0]?.skipped).toMatch(/arm it again/),
		);
		const { triggers: listed } = await triggers.state("p");
		expect(listed[0]).toMatchObject({ armed: false, disarmedByChange: true });
	});

	it("stays armed when only a step's place on the canvas changes", async () => {
		const { triggers, write } = setupTriggers([onSync]);
		await triggers.arm({
			project: "p",
			scope: "project",
			workflow: "on-sync",
			armed: true,
			pushWithoutAsking: false,
		});
		write({
			...onSync,
			steps: {
				go: { type: "ask", with: { title: "Go?" }, at: { x: 40, y: 80 } },
			},
		});
		const { triggers: listed } = await triggers.state("p");
		expect(listed[0]).toMatchObject({ armed: true });
	});

	it("refuses to arm a workflow whose agent would use Bypass", async () => {
		const { triggers } = setupTriggers([
			{
				...onSync,
				inputs: {
					agent: {
						type: "agent",
						title: "Agent",
						default: { provider: "x", permissionMode: "allow" },
					},
				},
			},
		]);
		await expect(
			triggers.arm({
				project: "p",
				scope: "project",
				workflow: "on-sync",
				armed: true,
				pushWithoutAsking: false,
			}),
		).rejects.toThrow(/Bypass/);
	});
});
