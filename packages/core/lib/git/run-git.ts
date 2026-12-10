import type { Machine, MachineEnv, RunResult } from "../machine/machine.ts";

// The machine a checkout is on.
export type MachineAt = (dir: string) => Machine;

// Runs git in `dir` and gives its output. Git's own message, without the
// "fatal: " prefix, becomes the error's message, so a caller can show it.
export type RunGit = (
	dir: string,
	args: readonly string[],
	input?: string,
) => Promise<string>;

// Plain English output, and never a prompt for credentials or an editor:
// nobody would see it. `true` as the editor keeps the message git proposes.
export const gitEnv: MachineEnv = {
	LC_ALL: "C",
	GIT_TERMINAL_PROMPT: "0",
	GIT_EDITOR: "true",
	GIT_SEQUENCE_EDITOR: "true",
};

const gitMessage = (stderr: string) => {
	const lines = stderr
		.trim()
		.split("\n")
		.map((line) => line.trim())
		.filter((line) => line !== "");
	const headline =
		lines.find((line) => /^(fatal|error): /.test(line)) ?? lines[0];
	return headline?.replace(/^(fatal|error): /, "");
};

const output = (
	args: readonly string[],
	{ code, stdout, stderr }: RunResult,
) => {
	if (code === 0) return stdout;
	throw new Error(
		gitMessage(stderr) || `git ${args.join(" ")} ended with code ${code}`,
	);
};

export const runGitOn =
	(machineAt: MachineAt): RunGit =>
	async (dir, args, input) =>
		output(
			args,
			await machineAt(dir).run("git", ["-C", dir, ...args], {
				env: gitEnv,
				maxBuffer: 64 * 1024 * 1024,
				...(input === undefined ? {} : { input }),
			}),
		).toString();

export const runGitBytesOn =
	(machineAt: MachineAt) =>
	async (dir: string, args: readonly string[]): Promise<Buffer> =>
		output(
			args,
			await machineAt(dir).run("git", ["-C", dir, ...args], {
				env: gitEnv,
				maxBuffer: 11 * 1024 * 1024,
			}),
		);
