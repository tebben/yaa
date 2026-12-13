import { accessSync, constants } from "node:fs";
import { userInfo } from "node:os";
import { delimiter, dirname, isAbsolute, join } from "node:path";
import { programNames } from "@yaa/contracts/program-names";
import type { CommandLine } from "./machine.ts";
import { posixCommandLine } from "./posix-command.ts";

const there = (path: string) => {
	try {
		accessSync(path, constants.X_OK);
		return true;
	} catch {
		// Not there, or not this user's to run.
		return false;
	}
};

// A program in an absolute folder of the PATH.
const onPath = (name: string, env: NodeJS.ProcessEnv) => {
	const names = programNames(name, process.platform, env["PATHEXT"]);
	return (env["PATH"] ?? "")
		.split(delimiter)
		.filter((folder) => isAbsolute(folder))
		.flatMap((folder) => names.map((file) => join(folder, file)))
		.find(there);
};

// Git for Windows' bash, which comes with the git yaa requires: beside the
// installation's `cmd` or `bin` folder that holds git, or two up from the
// `mingw64\bin` one. Never `bash` from the PATH, which on Windows may be WSL's.
const gitBash = (env: NodeJS.ProcessEnv) => {
	const git = onPath("git", env);
	if (git === undefined) return undefined;
	const folder = dirname(git);
	return [
		join(folder, "..", "bin", "bash.exe"),
		join(folder, "..", "..", "bin", "bash.exe"),
		join(folder, "bash.exe"),
	].find(there);
};

export type LocalShells = {
	// What terminals run.
	shell: string;
	commandLine(command: string, options: { login: boolean }): CommandLine;
};

// The shells of this machine. On Unix, the user's shell for terminals and
// for login command lines, and /bin/sh. On Windows, the shell SHELL names,
// where the user set it, else PowerShell, its newer pwsh where installed, for
// terminals, and Git for Windows' bash for command lines, found once it is
// first asked for.
export const localShells = (
	env: NodeJS.ProcessEnv = process.env,
): LocalShells => {
	if (process.platform !== "win32") {
		const shell = env["SHELL"] || userInfo().shell || "/bin/sh";
		return {
			shell,
			commandLine: (command, options) =>
				posixCommandLine(shell, command, options),
		};
	}
	let bash: string | undefined;
	return {
		shell:
			(env["SHELL"] || onPath("pwsh", env)) ??
			onPath("powershell", env) ??
			env["ComSpec"] ??
			"cmd.exe",
		commandLine(command, { login }) {
			bash ??= gitBash(env);
			if (bash === undefined) {
				throw new Error(
					"yaa runs commands with the bash that Git for Windows installs, and found none beside git",
				);
			}
			return { program: bash, args: [login ? "-lc" : "-c", command] };
		},
	};
};
