import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import type { LogRecord } from "@yaa/contracts/log";
import {
	environmentCommand,
	parseEnvironment,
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
// shell's, free of what an AppImage added; one run from a terminal in development already has it. A shell that
// cannot be asked leaves the app's own, and the log says why.
export const childEnvironment = async ({
	own: launched,
	packaged,
	log,
}: {
	own: NodeJS.ProcessEnv;
	packaged: boolean;
	log(record: LogRecord): void;
}): Promise<NodeJS.ProcessEnv> => {
	if (!packaged) return launched;
	const own = withoutAppImage(launched);
	const shell = own["SHELL"] || "/bin/sh";
	try {
		return withLoginEnvironment(own, await readLoginEnvironment(shell, own));
	} catch (error) {
		log({
			at: Date.now(),
			level: "warn",
			source: "main",
			message: "could not read the login shell's environment",
			data: { shell, error: String(error) },
		});
		return own;
	}
};
