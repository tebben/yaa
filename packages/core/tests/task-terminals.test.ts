import { tmpdir } from "node:os";
import { createLogger } from "@yaa/contracts/log";
import { describe, expect, it } from "vitest";
import { createProjects } from "../projects.ts";
import { openDatabase } from "../storage.ts";
import { createTerminals } from "../terminals.ts";

const setup = async () => {
	const db = openDatabase(":memory:");
	const projects = createProjects({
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
	const terminals = createTerminals({
		db,
		worktree: () => worktree,
		log: createLogger(() => {}, "core"),
		env: { PATH: process.env["PATH"] },
	});
	return { terminals, worktree: worktree.id };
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

	it("keeps a settled worktree's task terminals and drops a removed one's", async () => {
		const { terminals, worktree } = await setup();
		terminals.task(worktree, "teardown");
		terminals.keep({ listed: new Set([worktree]), inUse: new Set() });
		expect(terminals.list(worktree)).toHaveLength(1);
		terminals.keep({ listed: new Set(), inUse: new Set() });
		expect(terminals.list(worktree)).toEqual([]);
	});
});
