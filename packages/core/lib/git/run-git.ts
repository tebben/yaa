import { execFile } from "node:child_process";

// Runs git in `dir` and gives its output. Git's own message, without the
// "fatal: " prefix, becomes the error's message, so a caller can show it.
export type RunGit = (
	dir: string,
	args: readonly string[],
	input?: string,
) => Promise<string>;

// Plain English output, and never a prompt for credentials or an editor:
// nobody would see it. `true` as the editor keeps the message git proposes.
export const gitEnv = {
	...process.env,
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

export const runGit: RunGit = (dir, args, input) =>
	new Promise((resolve, reject) => {
		const child = execFile(
			"git",
			["-C", dir, ...args],
			{ env: gitEnv, maxBuffer: 64 * 1024 * 1024 },
			(error, stdout, stderr) => {
				if (error === null) resolve(stdout);
				else
					reject(
						new Error(gitMessage(stderr) || error.message, { cause: error }),
					);
			},
		);
		child.stdin?.end(input);
	});

export const runGitBytes = (dir: string, args: readonly string[]) =>
	new Promise<Buffer>((resolve, reject) => {
		execFile(
			"git",
			["-C", dir, ...args],
			{ env: gitEnv, encoding: "buffer", maxBuffer: 11 * 1024 * 1024 },
			(error, stdout, stderr) => {
				if (error === null) resolve(stdout);
				else reject(new Error(gitMessage(stderr.toString()) || error.message));
			},
		);
	});
