import type { Machine } from "../machine/machine.ts";
import { gitEnv } from "./run-git.ts";

export type NetworkRun = {
	// Ends git and everything it started, such as ssh and hooks.
	signal: AbortSignal;
	// The end of what git and its hooks have printed, as it grows.
	onOutput(output: string): void;
};

// Runs a git command that talks to a remote, which can take minutes. A
// failure's message is the end of its output.
export type RunNetworkGit = (
	dir: string,
	args: readonly string[],
	how: NetworkRun,
) => Promise<void>;

const KEPT_LINES = 40;

// A line redrawn with `\r`, as progress is, counts as its last drawing.
export const outputTail = (output: string) =>
	output
		.split("\n")
		.map((line) => line.replace(/\r+$/, "").split("\r").at(-1) ?? "")
		.join("\n")
		.trim()
		.split("\n")
		.slice(-KEPT_LINES)
		.join("\n");

export const runNetworkGitOn =
	(machine: Machine): RunNetworkGit =>
	async (dir, args, { signal, onOutput }) => {
		signal.throwIfAborted();
		const git = machine.start("git", ["-C", dir, ...args], { env: gitEnv });
		// Nothing is typed to git or its hooks.
		git.stdin.end();
		let output = "";
		const take = (chunk: string) => {
			output = `${output}${chunk}`.slice(-16_000);
			onOutput(outputTail(output));
		};
		git.stdout.setEncoding("utf8").on("data", take);
		git.stderr.setEncoding("utf8").on("data", take);
		signal.addEventListener("abort", git.stop, { once: true });
		const { code, failed } = await git.ended;
		signal.removeEventListener("abort", git.stop);
		if (failed !== undefined) throw new Error(failed);
		if (signal.aborted) throw new Error("Cancelled");
		if (code !== 0) {
			throw new Error(outputTail(output) || `git ended with ${code}`);
		}
	};
