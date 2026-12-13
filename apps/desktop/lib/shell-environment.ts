import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { userInfo } from "node:os";
import type { LogRecord } from "@yaa/contracts/log";
import {
	environmentCommand,
	parseEnvironment,
	storedLoginEnvironment,
	storeLoginEnvironment,
	withLoginEnvironment,
	withoutAppImage,
} from "../environment.ts";

const TIMEOUT_MS = 10_000;

// Runs the user's shell as a login and interactive one, which reads every
// startup file that may add to PATH.
const readLoginEnvironment = (shell: string, own: NodeJS.ProcessEnv) =>
	new Promise<Record<string, string>>((resolve, reject) => {
		const mark = randomUUID();
		const child = execFile(
			shell,
			["-ilc", environmentCommand(mark)],
			{ env: own, timeout: TIMEOUT_MS, killSignal: "SIGKILL" },
			(error, stdout) => {
				// The command may have printed all of it even when a startup file
				// made the shell exit badly.
				const found = parseEnvironment(stdout, mark);
				if (found !== undefined) resolve(found);
				else reject(error ?? new Error("The shell printed no environment"));
			},
		);
		child.stdin?.end();
	});

// The environment of core and the plugin host. A packaged app takes the login
// shell's, free of what an AppImage added; one run from a terminal in
// development already has it. The shell's startup files can take a second, so
// a launch starts with what the last one read, kept in `stored`, and reads it
// anew for the next launch. The first launch, or one with another shell, waits
// for it. A shell that cannot be asked leaves the app's own, and the log says
// why.
export const childEnvironment = async ({
	own: launched,
	packaged,
	stored,
	log,
}: {
	own: NodeJS.ProcessEnv;
	packaged: boolean;
	// The file the login shell's variables are kept in between launches.
	stored: string;
	log(record: LogRecord): void;
}): Promise<NodeJS.ProcessEnv> => {
	// Windows starts an app with the user's whole environment, and has no
	// login shell to ask.
	if (!packaged || process.platform === "win32") return launched;
	const own = withoutAppImage(launched);
	// The user's shell, also where an app started from the Finder may not be
	// told it.
	const shell = own["SHELL"] || userInfo().shell || "/bin/sh";
	const warn = (message: string, error: unknown) =>
		log({
			at: Date.now(),
			level: "warn",
			source: "main",
			message,
			data: { shell, error: String(error) },
		});
	const fresh = readLoginEnvironment(shell, own).then((variables) => {
		// Only the user may read it: startup files may export tokens.
		writeFile(stored, storeLoginEnvironment(shell, variables), {
			mode: 0o600,
		}).catch((error: unknown) =>
			warn("could not keep the login shell's environment", error),
		);
		return variables;
	});
	const kept = await readFile(stored, "utf8").then(
		(text) => storedLoginEnvironment(text, shell),
		() => undefined,
	);
	if (kept !== undefined) {
		fresh.catch((error: unknown) =>
			warn("could not read the login shell's environment", error),
		);
		return withLoginEnvironment(own, kept);
	}
	try {
		return withLoginEnvironment(own, await fresh);
	} catch (error) {
		warn("could not read the login shell's environment", error);
		return own;
	}
};
