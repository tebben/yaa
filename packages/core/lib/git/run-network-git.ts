import { spawn } from "node:child_process";
import { KILL_AFTER_MS, signalGroup } from "../process-group.ts";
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

export const runNetworkGit: RunNetworkGit = (dir, args, { signal, onOutput }) =>
	new Promise((resolve, reject) => {
		signal.throwIfAborted();
		// A session of its own has no terminal to ask for a passphrase on, and
		// a group that can be ended whole.
		const child = spawn("git", ["-C", dir, ...args], {
			env: gitEnv,
			detached: true,
			stdio: ["ignore", "pipe", "pipe"],
		});
		let output = "";
		const take = (chunk: string) => {
			output = `${output}${chunk}`.slice(-16_000);
			onOutput(outputTail(output));
		};
		child.stdout.setEncoding("utf8").on("data", take);
		child.stderr.setEncoding("utf8").on("data", take);
		let kill: NodeJS.Timeout | undefined;
		const abort = () => {
			signalGroup(child.pid, "SIGTERM");
			kill = setTimeout(() => signalGroup(child.pid, "SIGKILL"), KILL_AFTER_MS);
		};
		signal.addEventListener("abort", abort, { once: true });
		const done = () => {
			clearTimeout(kill);
			signal.removeEventListener("abort", abort);
		};
		child.on("error", (error) => {
			done();
			reject(error);
		});
		child.on("close", (code) => {
			done();
			if (signal.aborted) reject(new Error("Cancelled"));
			else if (code === 0) resolve();
			else reject(new Error(outputTail(output) || `git ended with ${code}`));
		});
	});
