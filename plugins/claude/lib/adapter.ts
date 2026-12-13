// The Claude Code adapter is not shipped with yaa: it depends on Anthropic's
// Agent SDK, which yaa may not redistribute
// (docs/decisions/0058-claude-adapter-download.md). The first agent start
// downloads the versions the lockfile pins into the user's data folder.
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import {
	access,
	mkdir,
	mkdtemp,
	rename,
	rm,
	writeFile,
} from "node:fs/promises";
import { homedir } from "node:os";
import { isAbsolute, join } from "node:path";
import manifest from "../adapter/package.json" with { type: "json" };
import lockfile from "../adapter/package-lock.json" with { type: "json" };

const ENTRY =
	"node_modules/@agentclientprotocol/claude-agent-acp/dist/index.js";

// A folder per lockfile, so a new yaa with new versions downloads its own and
// an older one keeps working.
export const adapterFolder = (
	env: NodeJS.ProcessEnv,
	home: string,
	lock: string,
): string => {
	const data = env["XDG_DATA_HOME"];
	// The XDG specification has a relative path ignored.
	const base =
		data !== undefined && isAbsolute(data)
			? data
			: join(home, ".local", "share");
	const key = createHash("sha256").update(lock).digest("hex").slice(0, 16);
	return join(base, "yaa", "adapters", `claude-${key}`);
};

const exists = (path: string) =>
	access(path).then(
		() => true,
		() => false,
	);

// `--ignore-scripts`: nothing downloaded runs before it is used. The optional
// packages are the SDK's own copies of the CLI; yaa runs the user's.
const npmCi = (cwd: string) =>
	new Promise<void>((resolve, reject) => {
		const child = spawn(
			"npm",
			["ci", "--omit=optional", "--ignore-scripts", "--no-audit", "--no-fund"],
			{
				cwd,
				// stdout carries the agent protocol, so npm writes to stderr.
				stdio: ["ignore", process.stderr, process.stderr],
				// npm is a batch file on Windows, which only cmd runs; the
				// arguments are fixed, so cmd reads nothing it should not.
				shell: process.platform === "win32",
				windowsHide: true,
			},
		);
		child.on("error", (error) => {
			reject(
				new Error(
					`yaa needs npm to download the Claude Code adapter, and could not run it: ${error.message}`,
				),
			);
		});
		child.on("close", (code) => {
			if (code === 0) resolve();
			else {
				reject(
					new Error(`Downloading the Claude Code adapter failed (npm ${code})`),
				);
			}
		});
	});

// The adapter's program, downloaded first when it is not there yet. It is
// built in a folder of its own and moved into place whole, so a download that
// stops halfway leaves nothing that looks installed, and agents that start
// together do not write over each other.
export const installAdapter = async (): Promise<string> => {
	const lock = JSON.stringify(lockfile);
	const folder = adapterFolder(process.env, homedir(), lock);
	const entry = join(folder, ENTRY);
	if (await exists(entry)) return entry;

	console.error(`Downloading the Claude Code adapter into ${folder}`);
	await mkdir(join(folder, ".."), { recursive: true });
	const building = await mkdtemp(`${folder}.download-`);
	try {
		await writeFile(join(building, "package.json"), JSON.stringify(manifest));
		await writeFile(join(building, "package-lock.json"), lock);
		await npmCi(building);
		await rename(building, folder).catch(async (error: unknown) => {
			// Another agent put the folder in place first.
			if (!(await exists(entry))) throw error;
		});
	} finally {
		await rm(building, { recursive: true, force: true });
	}
	return entry;
};
