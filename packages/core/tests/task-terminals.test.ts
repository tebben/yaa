import { tmpdir } from "node:os";
import { createLogger } from "@yaa/contracts/log";
import { describe, expect, it } from "vitest";
import { createMachines, localMachine } from "../machine.ts";
import { createProjects } from "../projects.ts";
import { openDatabase } from "../storage.ts";
import { createTerminals } from "../terminals.ts";

const setup = async () => {
	const db = openDatabase(":memory:");
	const projects = createProjects({
		machines: createMachines({
			local: localMachine,
			listedHost: () => undefined,
		}),
		db,
		git: {
			mainCheckout: async (path) => path,
			defaultBranch: async () => "main",
		},
		home: "/home/nobody",
	});
	const added = await projects.add(tmpdir());
	if ("problem" in added) throw new Error(added.problem);
	const [worktree] = added.project.worktrees;
	if (worktree === undefined) throw new Error("No worktree");
	const open = () =>
		createTerminals({
			db,
			worktree: () => worktree,
			log: createLogger(() => {}, "core"),
			machineAt: () => ({ ...localMachine, shell: "/bin/sh" }),
		});
	const terminals = open();
	return { terminals, open, worktree: worktree.id };
};

const run = (command: string, signal = new AbortController().signal) => {
	const lines: string[] = [];
	return { command, signal, lines, line: (text: string) => lines.push(text) };
};

describe("task terminals", () => {
	it("runs commands with the worktree's index and stays once they ended", async () => {
		const { terminals, worktree } = await setup();
		const task = terminals.task(worktree, "setup");
		const first = run('printf "index %s\\n" "$YAA_WORKTREE_INDEX"');
		await expect(task.run(first)).resolves.toEqual({});
		expect(first.lines).toEqual(["index 0"]);
		await expect(task.run(run("exit 3"))).resolves.toEqual({
			problem: "exit code 3",
		});
		expect(terminals.list(worktree)).toMatchObject([{ id: task.id }]);
		terminals.close(task.id);
		expect(terminals.list(worktree)).toEqual([]);
	});

	// Programs such as cp close their output as they exit. That closes the
	// terminal, which hangs up whatever leads its session if it still runs.
	it("reports how a command ended that closed the terminal before it exited", async () => {
		const { terminals, worktree } = await setup();
		const task = terminals.task(worktree, "teardown");
		await expect(
			task.run(run("sh -c 'exec 0<&- 1>&- 2>&-; sleep 0.2'")),
		).resolves.toEqual({});
		terminals.close(task.id);
	});

	it("ends a command that is aborted or whose terminal is closed", async () => {
		const { terminals, worktree } = await setup();
		const task = terminals.task(worktree, "setup");
		const abort = new AbortController();
		const aborted = task.run(run("sleep 30", abort.signal));
		abort.abort();
		await expect(aborted).resolves.toEqual({
			problem: "ended by signal SIGTERM",
		});
		const closed = task.run(run("sleep 30"));
		terminals.close(task.id);
		await expect(closed).resolves.toEqual({ problem: "Stopped" });
		await expect(task.run(run("true"))).resolves.toEqual({
			problem: "Stopped",
		});
	});

	it("keeps an archived worktree's task terminals and drops a removed one's", async () => {
		const { terminals, worktree } = await setup();
		terminals.task(worktree, "teardown");
		terminals.keep({ listed: new Set([worktree]), inUse: new Set() });
		expect(terminals.list(worktree)).toHaveLength(1);
		terminals.keep({ listed: new Set(), inUse: new Set() });
		expect(terminals.list(worktree)).toEqual([]);
	});

	it("forwards input to a running command and cancels it on Ctrl+C", async () => {
		const { terminals, worktree } = await setup();
		const task = terminals.task(worktree, "setup");
		const prompt = run('printf "READY\\n"; read -r x; printf "got %s\\n" "$x"');
		const first = task.run(prompt);
		await expect.poll(() => prompt.lines.includes("READY")).toBe(true);
		terminals.write(task.id, "hello\r");
		await expect(first).resolves.toEqual({});
		expect(prompt.lines).toContain("got hello");

		const waiting = run('printf "WAIT\\n"; sleep 30');
		const cancelled = task.run(waiting);
		await expect.poll(() => waiting.lines.includes("WAIT")).toBe(true);
		terminals.write(task.id, "\x03");
		await expect(cancelled).resolves.toEqual({
			problem: "ended by signal SIGINT",
		});
		terminals.close(task.id);
	});

	it("hands over to a shell in the worktree and closes when it exits", async () => {
		const { terminals, worktree } = await setup();
		const task = terminals.task(worktree, "setup");
		let output = "";
		terminals.onOutput(({ id, data }) => {
			if (id === task.id) output += data;
		});
		await expect(task.run(run("true"))).resolves.toEqual({});
		task.shell();
		expect(terminals.list(worktree)).toMatchObject([
			{ id: task.id, title: "sh", cwd: tmpdir() },
		]);
		terminals.write(task.id, 'printf "IN:%s\\n" "$PWD"\r');
		await expect.poll(() => output).toContain(`IN:${tmpdir()}`);
		terminals.write(task.id, "exit\r");
		await expect.poll(() => terminals.list(worktree)).toEqual([]);

		const closed = terminals.task(worktree, "setup");
		terminals.close(closed.id);
		closed.shell();
		expect(terminals.list(worktree)).toEqual([]);
	});

	it("persists a handed-over terminal and stops it when the worktree is archived", async () => {
		const { terminals, open, worktree } = await setup();
		const task = terminals.task(worktree, "setup");
		let output = "";
		terminals.onOutput(({ id, data }) => {
			if (id === task.id) output += data;
		});
		await expect(task.run(run("true"))).resolves.toEqual({});
		task.shell();
		terminals.keep({ listed: new Set([worktree]), inUse: new Set() });
		expect(terminals.list(worktree)).toMatchObject([{ id: task.id }]);
		output = "";
		terminals.write(task.id, "echo stopped\r");
		expect(output).toBe("");
		terminals.shutdown();
		const reopened = open();
		expect(reopened.list(worktree)).toMatchObject([
			{ id: task.id, cwd: tmpdir() },
		]);
		reopened.close(task.id);
	});
});
