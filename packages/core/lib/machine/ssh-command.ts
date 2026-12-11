import type { FileKind, FileStat, MachineEnv } from "./machine.ts";

// A word a POSIX shell reads as exactly this text.
export const quote = (word: string) => `'${word.replaceAll("'", "'\\''")}'`;

const NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;

// The shell script that runs a program in a folder with variables set.
export const programScript = ({
	command,
	args,
	cwd,
	env = {},
}: {
	command: string;
	args: readonly string[];
	cwd?: string | undefined;
	env?: MachineEnv | undefined;
}) => {
	const variables = Object.entries(env).map(([name, value]) => {
		if (!NAME.test(name)) throw new Error(`Not a variable's name: ${name}`);
		return `${name}=${quote(value)}`;
	});
	const program = [
		"exec",
		...(variables.length > 0 ? ["env", ...variables] : []),
		...[command, ...args].map(quote),
	].join(" ");
	return cwd === undefined ? program : `cd -- ${quote(cwd)} && ${program}`;
};

// What ssh is given to run a script: the user's shell there, whichever it
// is, only starts sh.
export const remoteCommand = (script: string) => `sh -c ${quote(script)}`;

// A name ssh takes as a host: one from its configuration, or `user@host`.
// Anything else could be read as an option.
export const isHostName = (host: string) =>
	/^[A-Za-z0-9_][A-Za-z0-9_.@:%+-]*$/.test(host);

// What ssh itself said went wrong, without its warnings.
export const sshProblem = (stderr: string) => {
	const lines = stderr
		.split("\n")
		.map((line) => line.trim())
		.filter((line) => line !== "" && !line.startsWith("Warning: "));
	return (lines.at(-1) ?? "ssh failed").replace(/^ssh: /, "");
};

const KINDS: Readonly<Record<string, FileKind>> = {
	"regular file": "file",
	"regular empty file": "file",
	directory: "folder",
	"symbolic link": "link",
};

// What `stat -c '%F/%s/%Y'` printed.
export const parseStat = (output: string): FileStat => {
	const [kind = "", size = "", seconds = ""] = output.trim().split("/");
	return {
		kind: KINDS[kind] ?? "other",
		size: Number(size),
		mtimeMs: Number(seconds) * 1000,
	};
};

const TYPES: Readonly<Record<string, FileKind>> = {
	f: "file",
	d: "folder",
	l: "link",
};

// What `find -printf '%y %f\0'` printed.
export const parseEntries = (output: string) =>
	output
		.split("\0")
		.filter((entry) => entry !== "")
		.map((entry) => ({
			name: entry.slice(2),
			kind: TYPES[entry.charAt(0)] ?? "other",
		}));

// The hosts an ssh configuration names, in its order: every `Host` pattern
// that is a plain name.
export const configHosts = (config: string) => {
	const hosts = config.split("\n").flatMap((line) => {
		const [keyword = "", ...patterns] = line.trim().split(/[\s=]+/);
		return keyword.toLowerCase() === "host"
			? patterns.filter((pattern) => !/[*?!]/.test(pattern) && pattern !== "")
			: [];
	});
	return [...new Set(hosts)];
};
