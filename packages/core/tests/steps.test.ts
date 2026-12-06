import type { CoreEvent } from "@yaa/contracts/core-events";
import { createLogger, type LogRecord } from "@yaa/contracts/log";
import { worktreeSteps } from "@yaa/contracts/worktree-steps";
import { describe, expect, it } from "vitest";
import { createStepsRunner } from "../projects.ts";

const target = {
	worktree: "w1",
	index: 3,
	path: "/wt/one",
	checkout: "/repo",
};

// Steps from `file`, with a command that writes one line and succeeds, fails
// when named `false`, or runs until stopped when named `forever`.
const setup = (file: object) => {
	const events: CoreEvent[] = [];
	const lines: LogRecord[] = [];
	const ran: string[] = [];
	const printed: string[] = [];
	const shelled: string[] = [];
	const runner = createStepsRunner({
		git: { untracked: async () => [".env"] },
		events: { append: (event) => events.push(event) },
		log: createLogger((record) => lines.push(record), "core"),
		terminals: {
			task: (worktree, title) => ({
				id: `${worktree} ${title}`,
				print: (text) => printed.push(text),
				run: async ({ command, signal, line }) => {
					ran.push(command);
					line(`out of ${command}`);
					if (command === "forever") {
						await new Promise((resolve) =>
							signal.addEventListener("abort", resolve, { once: true }),
						);
					}
					return command === "false" ? { problem: "exit code 1" } : {};
				},
				shell: () => shelled.push(`${worktree} ${title}`),
			}),
		},
		read: async () => worktreeSteps.parse(file),
		copy: async ({ paths, copied }) => {
			for (const path of paths) copied(path);
		},
	});
	return { runner, events, lines, ran, printed, shelled };
};

const types = (events: readonly CoreEvent[]) => events.map(({ type }) => type);

// Lets the runner get as far as its command.
const settle = () => new Promise((resolve) => setImmediate(resolve));

describe("worktree steps", () => {
	it("copies, then runs the commands in a terminal, logging each step", async () => {
		const { runner, events, lines, ran, printed, shelled } = setup({
			copy: [".env*"],
			setup: ["one", "two"],
			teardown: ["down"],
		});
		await expect(runner.setup(target)).resolves.toEqual({});
		expect(ran).toEqual(["one", "two"]);
		expect(printed).toEqual(["Copied .env", "$ one", "$ two"]);
		expect(shelled).toEqual(["w1 setup"]);
		expect(lines.map(({ message }) => message)).toEqual([
			"setup: copy",
			"setup: one",
			"setup: two",
		]);
		expect(lines[0]).toMatchObject({
			worktree: "w1",
			data: { phase: "setup" },
		});
		expect(types(events)).toEqual([
			"worktree.steps.started",
			"worktree.steps.succeeded",
		]);
	});

	it("stops at the first failed step and records its last lines", async () => {
		const { runner, events, ran, printed, shelled } = setup({
			setup: ["false", "never"],
		});
		await expect(runner.setup(target)).resolves.toEqual({
			problem: "false: exit code 1",
		});
		expect(ran).toHaveLength(1);
		expect(printed).toContain("Failed: exit code 1");
		expect(shelled).toEqual(["w1 setup"]);
		expect(events.at(-1)).toEqual({
			type: "worktree.steps.failed",
			worktree: "w1",
			phase: "setup",
			step: "false",
			reason: "exit code 1",
			output: ["$ false", "out of false"],
		});
	});

	it("records nothing for a phase without steps", async () => {
		const { runner, events, shelled } = setup({ setup: ["one"] });
		await expect(runner.teardown(target)).resolves.toEqual({});
		expect(events).toEqual([]);
		expect(shelled).toEqual([]);
	});

	it("stops a running setup before tearing down, even one just started", async () => {
		const { runner, events, ran, shelled } = setup({
			setup: ["forever", "never"],
			teardown: ["down"],
		});
		const settingUp = runner.setup(target);
		await settle();
		await runner.teardown(target);
		await expect(settingUp).resolves.toEqual({ problem: "forever: Stopped" });
		runner.setup(target);
		await runner.stop("w1");
		expect(ran).toEqual(["forever", "down"]);
		expect(shelled).toEqual([]);
		expect(types(events).slice(-2)).toEqual([
			"worktree.steps.started",
			"worktree.steps.failed",
		]);
	});

	it("records a run that is under way when the core exits, once", async () => {
		const { runner, events, shelled } = setup({ setup: ["forever"] });
		const settingUp = runner.setup(target);
		await settle();
		runner.shutdown();
		await settingUp;
		expect(shelled).toEqual([]);
		expect(types(events)).toEqual([
			"worktree.steps.started",
			"worktree.steps.failed",
		]);
	});

	it("reports setupStatus as none, running, or failed", async () => {
		const none = setup({});
		void none.runner.setup(target);
		await expect(none.runner.setupStatus("w1")?.state).resolves.toBe("none");
		await expect(none.runner.setupStatus("w1")?.done).resolves.toEqual({});

		const running = setup({ setup: ["forever"] });
		void running.runner.setup(target);
		const runningStatus = running.runner.setupStatus("w1");
		await expect(runningStatus?.state).resolves.toBe("running");
		await running.runner.stop("w1");
		await expect(runningStatus?.done).resolves.toEqual({
			problem: "forever: Stopped",
		});

		const bad = setup({ unknownField: true });
		void bad.runner.setup(target);
		await expect(bad.runner.setupStatus("w1")?.state).resolves.toBe("failed");
		await expect(bad.runner.setupStatus("w1")?.done).resolves.toMatchObject({
			problem: expect.any(String),
		});
	});
});
