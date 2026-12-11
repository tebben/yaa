import { execFile } from "node:child_process";
import { constants } from "node:fs";
import { access, stat } from "node:fs/promises";
import { delimiter, isAbsolute, join } from "node:path";
import type {
	Detection,
	PluginContext,
	ProgramOptions,
	ProgramResult,
} from "@yaa/plugin-api";

const TIMEOUT_MS = 10_000;
const MAX_BUFFER = 10 * 1024 * 1024;

type Programs = PluginContext["programs"];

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
	// A relative entry would name a different program in each folder.
	for (const folder of folders.filter((entry) => isAbsolute(entry))) {
		const path = join(folder, name);
		if (await runnable(path)) return path;
	}
	return undefined;
};

const run = (
	path: string,
	args: string[],
	options?: ProgramOptions,
): Promise<ProgramResult> =>
	new Promise((resolve, reject) => {
		const child = execFile(
			path,
			args,
			{
				timeout: options?.timeoutMs ?? TIMEOUT_MS,
				maxBuffer: MAX_BUFFER,
				...(options?.cwd === undefined ? {} : { cwd: options.cwd }),
				...(options?.env === undefined
					? {}
					: { env: { ...process.env, ...options.env } }),
			},
			(error, stdout, stderr) => {
				if (error === null) resolve({ code: 0, stdout, stderr });
				else if (typeof error.code === "number") {
					resolve({ code: error.code, stdout, stderr });
				} else reject(error);
			},
		);
		if (options?.input !== undefined) {
			child.stdin?.write(options.input);
		}
		child.stdin?.end();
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

// The programs installed on this machine.
export const createProgramsApi = (): Programs => programsOf({ find, run });
