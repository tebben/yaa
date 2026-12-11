import { createHash } from "node:crypto";
import { basename, extname } from "node:path";
import type { MachineEnv } from "./machine.ts";
import type { SshMachine } from "./ssh-machine.ts";

// How long a program a plugin runs on a host gets, when it does not say.
const TIMEOUT_MS = 10_000;
const MAX_OUTPUT_BYTES = 10 * 1024 * 1024;
// What the PATH is printed after: a profile may print lines of its own.
const MARK = "yaa-path:";

type Host = Pick<
	SshMachine,
	"run" | "start" | "files" | "shell" | "home" | "host" | "connect"
>;

export type HostRunOptions = {
	cwd?: string | undefined;
	env?: MachineEnv | undefined;
	input?: string | undefined;
	timeoutMs?: number | undefined;
};

// The programs of an SSH host that agents need there
// (docs/decisions/0119-ssh-projects.md): found and run with the PATH of the
// user's login shell, as a terminal there has it, since ssh gives a command
// a shorter one that mostly lacks what the user installed.
export type HostPrograms = {
	// The PATH of the user's interactive login shell there, asked once.
	path(): Promise<string>;
	// The path of a program on that PATH, or undefined when there is none.
	find(name: string): Promise<string | undefined>;
	// Runs a program to its end, whatever its exit code. One that cannot
	// start or takes more than `timeoutMs` rejects.
	run(
		path: string,
		args: readonly string[],
		options?: HostRunOptions,
	): Promise<{ code: number; stdout: string; stderr: string }>;
	// A path as the host has it: a leading ~ is the home folder there.
	resolved(path: string): string;
	// The command that runs a script of this machine on the host, with the
	// Node.js there: the script is copied to the host first, unless it is
	// there already. Rejects when the host has no `node`.
	nodeLaunch(
		script: string,
		args: string[],
		env: Record<string, string>,
	): Promise<{ command: string; args: string[]; env: Record<string, string> }>;
};

export const createHostPrograms = (
	machine: Host,
	// A file of this machine.
	read: (path: string) => Promise<Buffer | undefined>,
): HostPrograms => {
	// Runs a program to its end, with the variables given on top of the
	// host's own.
	const execute: HostPrograms["run"] = async (program, args, options = {}) => {
		const child = machine.start(program, args, {
			...(options.cwd === undefined ? {} : { cwd: options.cwd }),
			...(options.env === undefined ? {} : { env: options.env }),
		});
		let size = 0;
		let problem: string | undefined;
		const collect = (chunks: Buffer[]) => (chunk: Buffer) => {
			size += chunk.length;
			if (size > MAX_OUTPUT_BYTES) {
				problem = `${program} wrote more than yaa keeps`;
				child.kill();
			} else chunks.push(chunk);
		};
		const out: Buffer[] = [];
		const err: Buffer[] = [];
		child.stdout.on("data", collect(out));
		child.stderr.on("data", collect(err));
		// A child that exits before reading stdin closes the pipe with EPIPE;
		// the process's own exit code or failure reports whether it succeeded.
		child.stdin.on("error", (error: NodeJS.ErrnoException) => {
			if (error.code !== "EPIPE") problem ??= error.message;
		});
		if (options.input === undefined) child.stdin.end();
		else child.stdin.end(options.input);
		const limit = options.timeoutMs ?? TIMEOUT_MS;
		const timer = setTimeout(() => {
			problem = `${program} took more than ${limit} ms on ${machine.host}`;
			child.kill();
		}, limit);
		const { code, failed } = await child.ended;
		clearTimeout(timer);
		if (problem !== undefined) throw new Error(problem);
		if (failed !== undefined) throw new Error(failed);
		if (code === null) throw new Error(`${program} was ended by a signal`);
		return {
			code,
			stdout: Buffer.concat(out).toString(),
			stderr: Buffer.concat(err).toString(),
		};
	};

	// Runs the user's shell as a login and interactive one, which reads every
	// startup file that may add to PATH, as a terminal there does. The shell
	// is the host's only once connected.
	const askPath = async () => {
		await machine.connect();
		const { stdout } = await execute(
			machine.shell,
			["-ilc", `printf '\\n${MARK}%s\\n' "$PATH"`],
			{},
		);
		const line = stdout.split("\n").findLast((text) => text.startsWith(MARK));
		if (line === undefined) {
			throw new Error(`${machine.host} did not say its PATH`);
		}
		return line.slice(MARK.length);
	};
	let loginPath: Promise<string> | undefined;
	const path = () => {
		if (loginPath !== undefined) return loginPath;
		const asked = askPath();
		loginPath = asked;
		// Asked again after a failure, such as a connection that is gone.
		asked.catch(() => {
			if (loginPath === asked) loginPath = undefined;
		});
		return asked;
	};

	const find = async (name: string) => {
		const { code, stdout } = await machine.run(
			"sh",
			["-c", 'command -v -- "$1"', "sh", name],
			{ env: { PATH: await path() } },
		);
		const found = stdout.toString().trim();
		return code === 0 && found.startsWith("/") ? found : undefined;
	};

	const run: HostPrograms["run"] = async (program, args, options = {}) =>
		execute(program, args, {
			...options,
			env: { PATH: await path(), ...options.env },
		});

	// A copy per content, so each version of yaa finds its own.
	const placed = async (script: string) => {
		const bytes = await read(script);
		if (bytes === undefined) throw new Error(`There is no ${script}`);
		const key = createHash("sha256").update(bytes).digest("hex").slice(0, 16);
		const folder = `${machine.home}/.cache/yaa/programs`;
		// The scripts are ES modules, which Node.js tells from the name.
		const name = `${basename(script, extname(script))}-${key}.mjs`;
		const there = `${folder}/${name}`;
		if ((await machine.files.stat(there)) !== undefined) return there;
		await machine.files.makeFolder(folder);
		// Written beside it and moved into place whole, so a copy that stops
		// halfway is never run.
		const partial = `${folder}/.${name}.${process.pid}`;
		await machine.files.write(partial, bytes);
		await machine.files.rename(partial, there);
		return there;
	};

	return {
		path,
		find,
		run,
		resolved: (file) =>
			file === "~" || file.startsWith("~/")
				? `${machine.home}${file.slice(1)}`
				: file,
		async nodeLaunch(script, args, env) {
			const node = await find("node");
			if (node === undefined) {
				throw new Error(
					`Node.js was not found on ${machine.host}. Install it and make sure \`node\` is on the PATH of your login shell there.`,
				);
			}
			return {
				command: node,
				args: [await placed(script), ...args],
				env: { ...env, PATH: await path() },
			};
		},
	};
};
