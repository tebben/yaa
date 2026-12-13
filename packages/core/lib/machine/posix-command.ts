import type { CommandLine } from "./machine.ts";

// A command line on a Unix system: in the user's shell as a login shell, as
// a terminal would start it, or else in the system's POSIX shell.
export const posixCommandLine = (
	shell: string,
	command: string,
	{ login }: { login: boolean },
): CommandLine =>
	login
		? { program: shell, args: ["-lc", command] }
		: { program: "/bin/sh", args: ["-c", command] };
