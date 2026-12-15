import { constants } from "node:fs";
import { access, mkdtemp, readdir, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, isAbsolute, join } from "node:path";
import { programNames } from "@yaa/contracts/program-names";
import type {
	Detection,
	PluginContext,
	ProgramOptions,
	ProgramResult,
	Programs,
} from "@yaa/plugin-api";
import spawn from "cross-spawn";

const TIMEOUT_MS = 10_000;
const MAX_BUFFER = 10 * 1024 * 1024;

const runnable = async (path: string) => {
	try {
		await access(path, constants.X_OK);
		return (await stat(path)).isFile();
	} catch {
		// Not there, or not this user's to run.
		return false;
	}
};

const find = async (name: string) => {
	const folders = (process.env["PATH"] ?? "").split(delimiter);
	const names = programNames(name, process.platform, process.env["PATHEXT"]);
	// A relative entry would name a different program in each folder.
	for (const folder of folders.filter((entry) => isAbsolute(entry))) {
		for (const file of names) {
			const path = join(folder, file);
			if (await runnable(path)) return path;
		}
	}
	return undefined;
};

// Runs a program and gathers what it writes. cross-spawn runs a Windows
// batch file, as npm installs programs, through cmd with its arguments
// quoted; anywhere else it is Node's own spawn.
const run = (
	path: string,
	args: string[],
	options?: ProgramOptions,
): Promise<ProgramResult> =>
	new Promise((resolve, reject) => {
		const child = spawn(path, args, {
			...(options?.cwd === undefined ? {} : { cwd: options.cwd }),
			...(options?.env === undefined
				? {}
				: { env: { ...process.env, ...options.env } }),
			windowsHide: true,
		});
		const out: Buffer[] = [];
		const err: Buffer[] = [];
		let size = 0;
		let problem: Error | undefined;
		const gather = (into: Buffer[]) => (chunk: Buffer) => {
			size += chunk.length;
			if (size > MAX_BUFFER) {
				problem ??= new Error(`${path} wrote more than ${MAX_BUFFER} bytes`);
				child.kill();
				return;
			}
			into.push(chunk);
		};
		child.stdout?.on("data", gather(out));
		child.stderr?.on("data", gather(err));
		const timeoutMs = options?.timeoutMs ?? TIMEOUT_MS;
		const timer = setTimeout(() => {
			problem ??= new Error(`${path} took more than ${timeoutMs} ms`);
			child.kill();
		}, timeoutMs);
		child.on("error", (error) => {
			problem ??= error;
		});
		child.on("close", (code) => {
			clearTimeout(timer);
			if (problem !== undefined) reject(problem);
			else if (code === null)
				reject(new Error(`${path} was ended by a signal`));
			else {
				resolve({
					code,
					stdout: Buffer.concat(out).toString(),
					stderr: Buffer.concat(err).toString(),
				});
			}
		});
		// A program that ends without reading its input closes the pipe first:
		// its code tells how it went.
		child.stdin?.on("error", () => undefined);
		child.stdin?.end(options?.input);
	});

// A plugin's way to the programs of a machine, from how one is found and run
// there.
export const programsOf = ({
	find,
	run,
}: Pick<Programs, "find" | "run">): Programs => ({
	find,
	run,
	async detect(name, { parseVersion, missing, env }): Promise<Detection> {
		const path = await find(name);
		if (path === undefined) return { installed: false, problem: missing };
		const { code, stdout, stderr } = await run(path, ["--version"], { env });
		const version = parseVersion(stdout);
		return code === 0 && version !== undefined
			? { installed: true, version }
			: {
					installed: false,
					problem: `\`${path} --version\` failed: ${(stderr || stdout).trim()}`,
				};
	},
});

// Runs a program with a new empty folder where `{folder}` stands in its
// arguments, and gathers the files it wrote at the folder's top.
const runForFiles = async (
	path: string,
	args: string[],
	options?: ProgramOptions,
) => {
	const folder = await mkdtemp(join(tmpdir(), "yaa-program-"));
	try {
		const result = await run(
			path,
			args.map((arg) => arg.replaceAll("{folder}", folder)),
			options,
		);
		const entries = await readdir(folder, { withFileTypes: true });
		const files = await Promise.all(
			entries
				.filter((entry) => entry.isFile())
				.map(async (entry) => ({
					name: entry.name,
					bytes: new Uint8Array(await readFile(join(folder, entry.name))),
				})),
		);
		return { ...result, files };
	} finally {
		await rm(folder, { recursive: true, force: true });
	}
};

// The programs installed on this machine.
export const createProgramsApi = (): PluginContext["programs"] => ({
	...programsOf({ find, run }),
	runForFiles,
});
