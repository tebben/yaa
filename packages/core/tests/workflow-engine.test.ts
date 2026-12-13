import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
	type WorkflowDefinitionIn,
	workflowStep,
} from "@yaa/contracts/workflow";
import type { WorkflowRun } from "@yaa/contracts/workflow-run";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createEventBus } from "../events.ts";
import { localMachine } from "../machine.ts";
import { openDatabase } from "../storage.ts";
import {
	createTriggers,
	createWorkflowArmingStore,
	createWorkflowOffStore,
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

// The steps here are Asks, child runs and web requests, which use no port
// but projects and fetch.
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
	options: {
		maxTriggeredRuns?: number;
		fetch?: WorkflowPorts["fetch"];
		plugins?: Partial<WorkflowPorts["plugins"]>;
	} = {},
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
		bots: { answer: unused, repliesAsk: unused, reply: unused, name: unused },
		shell: unused,
		notify: unused,
		fetch: options.fetch ?? unused,
		plugins: {
			catalog: () => ({ steps: [], events: [], views: [] }),
			templates: async () => [],
			run: unused,
			cancel: () => {},
			...options.plugins,
		},
	};
	const runs = new Map<string, WorkflowRun>();
	const bus = createEventBus({ changed: () => {}, failed: () => {} });
	const workflows = createWorkflows({
		store: createWorkflowRunStore(db),
		off: createWorkflowOffStore(db),
		ports,
		appDir: join(dir, "app-workflows"),
		appFiles: localMachine.files,
		filesAt: () => localMachine.files,
		record: () => {},
		changed: (run) => runs.set(run.id, run),
		listChanged: () => {},
		historyDays: () => 90,
		maxTriggeredRuns: () => options.maxTriggeredRuns ?? 2,
		events: bus,
		usage: () => ({ inputTokens: 0, outputTokens: 0, agentMs: 0 }),
		log: noLog,
	});
	const writeApp = (definition: WorkflowDefinitionIn) => {
		mkdirSync(join(dir, "app-workflows"), { recursive: true });
		writeFileSync(
			join(dir, "app-workflows", `${definition.id}.json`),
			JSON.stringify(definition),
		);
	};
	return { workflows, runs, db, write, writeApp, project, bus };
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
		const triggers = createTriggers({
			workflows: engine.workflows,
			store: createWorkflowArmingStore(engine.db),
			bus: engine.bus,
			projects: () => [engine.project],
			assigned: async () => [],
			changed: () => {},
			log: noLog,
		});
		return { ...engine, triggers };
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

const ask = (title: string, next?: string) => ({
	type: "ask" as const,
	with: { title },
	...(next === undefined ? {} : { next }),
});

const startRun = (
	workflows: ReturnType<typeof setup>["workflows"],
	workflow: string,
) => workflows.start({ project: "p", scope: "project", workflow, inputs: {} });

// A fetch that answers each call with the next of the responses.
const answering = (...responses: [status: number, body: string][]) => {
	const calls: string[] = [];
	const fetch = async (url: string) => {
		calls.push(url);
		const [status, body] = responses[calls.length - 1] ??
			responses.at(-1) ?? [200, ""];
		return new Response(body, { status });
	};
	return { fetch, calls };
};

describe("flow control", () => {
	it("goes on through the switch case the value names, or default", async () => {
		const { workflows, runs } = setup([
			{
				id: "sw",
				name: "Switch",
				start: "pick",
				steps: {
					pick: {
						type: "switch",
						with: { value: "{{ run.workflow }}", cases: ["Other", "Switch"] },
						next: { Switch: "matched", default: "fallback" },
					},
					matched: ask("Matched"),
					fallback: ask("Fallback"),
				},
			},
		]);
		const run = await startRun(workflows, "sw");
		await until(() => expect(runs.get(run)?.waiting?.step).toBe("matched"));
	});

	it("runs a forEach body per item, with the item and its index", async () => {
		const { fetch } = answering([200, '["a","b"]']);
		const { workflows, runs } = setup(
			[
				{
					id: "each",
					name: "Each",
					start: "get",
					steps: {
						get: {
							type: "http",
							with: { url: "https://x.test" },
							next: "loop",
						},
						loop: {
							type: "forEach",
							with: { items: "steps.get.body", body: "one", limit: 5 },
							next: "after",
						},
						one: ask("{{ loops.loop.item }} {{ loops.loop.index }}"),
						after: ask("{{ steps.loop.count }} done"),
					},
				},
			],
			{ fetch },
		);
		const run = await startRun(workflows, "each");
		const title = () => runs.get(run)?.waiting?.ask?.title;
		await until(() => expect(title()).toBe("a 0"));
		workflows.answer(run, "one", {}, undefined, undefined);
		await until(() => expect(title()).toBe("b 1"));
		expect(runs.get(run)?.round).toBe("2");
		workflows.answer(run, "one", {}, undefined, undefined);
		await until(() => expect(title()).toBe("2 done"));
	});

	it("fails a forEach with more items than its limit", async () => {
		const { fetch } = answering([200, "[1,2,3]"]);
		const { workflows, runs } = setup(
			[
				{
					id: "each",
					name: "Each",
					start: "get",
					steps: {
						get: {
							type: "http",
							with: { url: "https://x.test" },
							next: "loop",
						},
						loop: {
							type: "forEach",
							with: { items: "steps.get.body", body: "one", limit: 2 },
						},
						one: ask("One"),
					},
				},
			],
			{ fetch },
		);
		const run = await startRun(workflows, "each");
		await until(() => expect(runs.get(run)?.state).toBe("failed"));
		expect(runs.get(run)?.error).toMatch(/3 items, over its limit of 2/);
	});

	const parallel: WorkflowDefinitionIn = {
		id: "par",
		name: "Par",
		start: "split",
		steps: {
			split: {
				type: "parallel",
				with: { branches: ["left", "right"] },
				next: "join",
			},
			left: {
				type: "ask",
				with: {
					title: "Left",
					fields: [{ id: "name", type: "text", label: "Name" }],
				},
			},
			right: {
				type: "ask",
				with: {
					title: "Right",
					fields: [{ id: "name", type: "text", label: "Name" }],
				},
			},
			join: ask("{{ steps.left.name }} and {{ steps.right.name }}"),
		},
	};

	const branchesOf = async (
		runs: Map<string, WorkflowRun>,
		run: string,
	): Promise<[string, string]> => {
		await until(() => expect(runs.get(run)?.waiting?.children).toHaveLength(2));
		const [left = "", right = ""] = runs.get(run)?.waiting?.children ?? [];
		await until(() => expect(runs.get(right)?.state).toBe("waiting"));
		return [left, right];
	};

	it("runs parallel branches as runs of their own and joins their outputs", async () => {
		const { workflows, runs } = setup([parallel]);
		const run = await startRun(workflows, "par");
		const [left, right] = await branchesOf(runs, run);
		expect(runs.get(left)?.waiting?.ask?.title).toBe("Left");
		workflows.answer(left, "left", { name: "Ada" }, undefined, undefined);
		await until(() => expect(runs.get(left)?.state).toBe("succeeded"));
		expect(runs.get(run)?.state).toBe("waiting");
		workflows.answer(right, "right", { name: "Bo" }, undefined, undefined);
		await until(() =>
			expect(runs.get(run)?.waiting?.ask?.title).toBe("Ada and Bo"),
		);
	});

	it("fails the parallel step when a branch is cancelled, and cancels the others", async () => {
		const { workflows, runs } = setup([parallel]);
		const run = await startRun(workflows, "par");
		const [left, right] = await branchesOf(runs, run);
		workflows.act(left, "cancel", undefined);
		await until(() => expect(runs.get(run)?.state).toBe("failed"));
		expect(runs.get(run)?.error).toMatch(/Branch left was cancelled/);
		expect(runs.get(right)?.state).toBe("cancelled");
	});
});

describe("waits, timeouts and retries", () => {
	afterEach(() => {
		vi.useRealTimers();
	});

	it("waits a number of minutes", async () => {
		vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
		const { workflows, runs } = setup([
			{
				id: "later",
				name: "Later",
				start: "pause",
				steps: {
					pause: { type: "wait", with: { minutes: 5 }, next: "after" },
					after: ask("After"),
				},
			},
		]);
		const run = await startRun(workflows, "later");
		await until(() => expect(runs.get(run)?.waiting?.reason).toBe("time"));
		await vi.advanceTimersByTimeAsync(4 * 60_000);
		expect(runs.get(run)?.waiting?.reason).toBe("time");
		await vi.advanceTimersByTimeAsync(60_000);
		await until(() => expect(runs.get(run)?.waiting?.step).toBe("after"));
	});

	const onEvent: WorkflowDefinitionIn = {
		id: "on-event",
		name: "On event",
		start: "hold",
		steps: {
			hold: {
				type: "wait",
				with: {
					event: "kb.source.synced",
					when: { path: "event.queued", op: "eq", value: 0 },
					timeoutMinutes: 10,
				},
				next: { next: "came", timeout: "late" },
			},
			came: ask("Came"),
			late: ask("Late"),
		},
	};

	it("waits for an event its condition accepts", async () => {
		const { workflows, runs, bus } = setup([onEvent]);
		const run = await startRun(workflows, "on-event");
		await until(() => expect(runs.get(run)?.waiting?.reason).toBe("event"));
		bus.publish({ ...event, queued: 3 });
		bus.publish({ ...event, project: "other" });
		await new Promise((resolve) => setTimeout(resolve, 20));
		expect(runs.get(run)?.waiting?.reason).toBe("event");
		bus.publish(event);
		await until(() => expect(runs.get(run)?.waiting?.step).toBe("came"));
	});

	it("goes on through timeout when no event comes in time", async () => {
		vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
		const { workflows, runs } = setup([onEvent]);
		const run = await startRun(workflows, "on-event");
		await until(() => expect(runs.get(run)?.waiting?.reason).toBe("event"));
		await vi.advanceTimersByTimeAsync(10 * 60_000);
		await until(() => expect(runs.get(run)?.waiting?.step).toBe("late"));
	});

	it("answers an Ask with its defaults when its time is up", async () => {
		vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
		const { workflows, runs } = setup([
			{
				id: "timed",
				name: "Timed",
				start: "check",
				steps: {
					check: {
						type: "approve",
						with: {
							title: "Ship?",
							timeout: { minutes: 30, port: "rejected" },
						},
						next: { approved: "ship", rejected: "hold" },
					},
					ship: ask("Ship"),
					hold: ask("Hold: {{ steps.check.note }}"),
				},
			},
		]);
		const run = await startRun(workflows, "timed");
		await until(() => expect(runs.get(run)?.waiting?.until).toBeTruthy());
		await vi.advanceTimersByTimeAsync(30 * 60_000);
		await until(() =>
			expect(runs.get(run)?.waiting?.ask?.title).toBe(
				"Hold: No answer in time",
			),
		);
	});

	it("checks the answers of number and date fields", async () => {
		const { workflows, runs } = setup([
			{
				id: "form",
				name: "Form",
				start: "fill",
				steps: {
					fill: {
						type: "ask",
						with: {
							title: "Fill",
							fields: [
								{ id: "count", type: "number", label: "Count" },
								{ id: "day", type: "date", label: "Day" },
							],
						},
					},
				},
			},
		]);
		const run = await startRun(workflows, "form");
		await until(() => expect(runs.get(run)?.state).toBe("waiting"));
		const answer = (values: Record<string, string>) => () =>
			workflows.answer(run, "fill", values, undefined, undefined);
		expect(answer({ count: "many" })).toThrow(/Count must be a number/);
		expect(answer({ day: "13-12-2026" })).toThrow(/Day must be a date/);
		answer({ count: "3", day: "2026-12-13" })();
		await until(() => expect(runs.get(run)?.state).toBe("succeeded"));
	});

	it("retries a failing step after its backoff, and fails once out of attempts", async () => {
		vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
		const flaky = answering([500, ""], [500, ""], [200, "ok"]);
		const { workflows, runs } = setup(
			[
				{
					id: "flaky",
					name: "Flaky",
					start: "get",
					steps: {
						get: {
							type: "http",
							with: { url: "https://x.test" },
							retry: { attempts: 1, backoffSeconds: 5 },
						},
					},
				},
			],
			{ fetch: flaky.fetch },
		);
		const run = await startRun(workflows, "flaky");
		await until(() => expect(runs.get(run)?.waiting?.reason).toBe("retry"));
		await vi.advanceTimersByTimeAsync(5000);
		await until(() => expect(runs.get(run)?.state).toBe("failed"));
		expect(flaky.calls).toHaveLength(2);
		expect(runs.get(run)?.steps.map(({ state }) => state)).toEqual([
			"failed",
			"failed",
		]);
		workflows.act(run, "retry", undefined);
		await until(() => expect(runs.get(run)?.state).toBe("succeeded"));
	});
});

describe("stepping in", () => {
	it("skips a step through its first port", async () => {
		const { workflows, runs } = setup([
			{
				id: "skip",
				name: "Skip",
				start: "first",
				steps: { first: ask("First", "second"), second: ask("Second") },
			},
		]);
		const run = await startRun(workflows, "skip");
		await until(() => expect(runs.get(run)?.waiting?.step).toBe("first"));
		workflows.act(run, "skip", undefined);
		await until(() => expect(runs.get(run)?.waiting?.step).toBe("second"));
		expect(runs.get(run)?.steps[0]?.state).toBe("skipped");
	});

	it("retries from an earlier step", async () => {
		const { workflows, runs } = setup([
			{
				id: "back",
				name: "Back",
				start: "first",
				steps: { first: ask("First", "second"), second: ask("Second") },
			},
		]);
		const run = await startRun(workflows, "back");
		await until(() => expect(runs.get(run)?.waiting?.step).toBe("first"));
		workflows.answer(run, "first", {}, undefined, undefined);
		await until(() => expect(runs.get(run)?.waiting?.step).toBe("second"));
		workflows.act(run, "retry", "first");
		await until(() => expect(runs.get(run)?.waiting?.step).toBe("first"));
	});

	it("edits the failed step for this run only and runs it again", async () => {
		const { fetch, calls } = answering([404, ""], [200, "ok"]);
		const { workflows, runs, write } = setup(
			[
				{
					id: "edit",
					name: "Edit",
					start: "get",
					steps: { get: { type: "http", with: { url: "https://x.test/a" } } },
				},
			],
			{ fetch },
		);
		const run = await startRun(workflows, "edit");
		await until(() => expect(runs.get(run)?.state).toBe("failed"));
		const edit = (step: unknown) => () =>
			workflows.editStep(run, "get", workflowStep.parse(step));
		expect(edit({ type: "notify", with: { title: "x", body: "" } })).toThrow(
			/Keep the step's type/,
		);
		edit({ type: "http", with: { url: "https://x.test/b" } })();
		await until(() => expect(runs.get(run)?.state).toBe("succeeded"));
		expect(calls).toEqual(["https://x.test/a", "https://x.test/b"]);
		expect(runs.get(run)?.definition.steps["get"]).toMatchObject({
			with: { url: "https://x.test/b" },
		});
		write({
			id: "edit",
			name: "Edit",
			start: "get",
			steps: { get: { type: "http", with: { url: "https://x.test/a" } } },
		});
		const [entry] = await workflows.list("p");
		expect(entry?.definition?.steps["get"]).toMatchObject({
			with: { url: "https://x.test/a" },
		});
	});
});

describe("plugins", () => {
	const catalog = {
		steps: [
			{
				id: "hello.shout",
				plugin: "hello",
				title: "Shout",
				description: "",
				settings: {
					text: { type: "text" as const, label: "Text" },
					times: { type: "number" as const, label: "Times", default: 1 },
				},
				outputs: { text: { type: "string" as const } },
			},
		],
		events: [
			{
				name: "hello.greeted",
				plugin: "hello",
				title: "Greeted",
				description: "",
			},
		],
		views: [{ id: "hello.card", plugin: "hello", title: "Card" }],
	};
	const shouting: WorkflowDefinitionIn = {
		id: "shouting",
		name: "Shouting",
		start: "shout",
		steps: {
			shout: {
				type: "plugin",
				uses: "hello.shout",
				with: { text: "hi {{ run.workflow }}" },
				next: "look",
			},
			look: {
				type: "ask",
				with: {
					title: "{{ steps.shout.text }}",
					show: [{ view: "hello.card", step: "shout" }],
				},
			},
		},
	};

	it("runs a plugin step with its settings rendered, defaults filled in, and its output checked", async () => {
		const calls: unknown[] = [];
		const { workflows, runs } = setup([shouting], {
			plugins: {
				catalog: () => catalog,
				run: async (params) => {
					calls.push(params.settings);
					return {
						output: { text: String(params.settings["text"]).toUpperCase() },
					};
				},
			},
		});
		expect((await workflows.list("p"))[0]?.errors).toEqual([]);
		const run = await workflows.start({
			project: "p",
			scope: "project",
			workflow: "shouting",
			inputs: {},
		});
		await until(() => expect(runs.get(run)?.state).toBe("waiting"));
		expect(calls).toEqual([{ text: "hi Shouting", times: 1 }]);
		expect(runs.get(run)?.waiting?.ask?.title).toBe("HI SHOUTING");
	});

	it("fails a plugin step whose output is not what the plugin declares", async () => {
		const { workflows, runs } = setup([shouting], {
			plugins: {
				catalog: () => catalog,
				run: async () => ({ output: { text: 3 } }),
			},
		});
		const run = await workflows.start({
			project: "p",
			scope: "project",
			workflow: "shouting",
			inputs: {},
		});
		await until(() => expect(runs.get(run)?.state).toBe("failed"));
		expect(runs.get(run)?.error).toMatch(/text must be a string/);
	});

	it("lists what no loaded plugin contributes as problems", async () => {
		const { workflows } = setup([
			{
				...shouting,
				triggers: [{ type: "event", event: "hello.greeted" }],
			},
		]);
		const messages = (await workflows.list("p"))[0]?.errors.map(
			({ message }) => message,
		);
		expect(messages).toEqual(
			expect.arrayContaining([
				expect.stringMatching(/neither core nor a loaded plugin publishes/),
				expect.stringMatching(/uses hello.shout, which no loaded plugin/),
				expect.stringMatching(/view hello.card, which no loaded plugin/),
			]),
		);
	});

	it("starts an armed workflow on a plugin's event", async () => {
		const engine = setup(
			[
				asking("on-greet", {
					triggers: [{ type: "event", event: "hello.greeted" }],
				}),
			],
			{ plugins: { catalog: () => catalog } },
		);
		const triggers = createTriggers({
			workflows: engine.workflows,
			store: createWorkflowArmingStore(engine.db),
			bus: engine.bus,
			projects: () => [engine.project],
			assigned: async () => [],
			changed: () => {},
			log: noLog,
		});
		await triggers.arm({
			project: "p",
			scope: "project",
			workflow: "on-greet",
			armed: true,
			pushWithoutAsking: false,
		});
		engine.bus.publish({
			type: "plugin",
			plugin: "hello",
			name: "hello.greeted",
			project: null,
			data: { who: "you" },
		});
		await until(() =>
			expect(engine.bus.recent()[0]?.outcomes[0]?.run).toBeTruthy(),
		);
	});

	it("offers a plugin's templates beside core's and adds one", async () => {
		const { workflows } = setup([], {
			plugins: {
				catalog: () => catalog,
				templates: async () => [
					{ plugin: "hello", data: shouting },
					{ plugin: "hello", data: { id: "broken" } },
				],
			},
		});
		const offered = await workflows.templates();
		expect(offered.find(({ plugin }) => plugin === "hello")).toEqual({
			id: "hello/shouting",
			name: "Shouting",
			description: "",
			plugin: "hello",
		});
		expect(offered.filter(({ plugin }) => plugin === "hello")).toHaveLength(1);
		await workflows.addTemplate("hello/shouting", "project", "p");
		expect((await workflows.list("p"))[0]).toMatchObject({
			id: "shouting",
			errors: [],
		});
	});

	it("keeps an app workflow turned off in a project from starting there", async () => {
		const { workflows, writeApp } = setup([]);
		writeApp(asking("everywhere"));
		workflows.setOff("p", "everywhere", true);
		expect((await workflows.list("p"))[0]).toMatchObject({
			id: "everywhere",
			offIn: ["p"],
		});
		await expect(
			workflows.start({
				project: "p",
				scope: "app",
				workflow: "everywhere",
				inputs: {},
			}),
		).rejects.toThrow(/turned off in demo/);
		workflows.setOff("p", "everywhere", false);
		expect((await workflows.list("p"))[0]?.offIn).toEqual([]);
	});
});
