import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { cp, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { nodeLaunch } from "../agents/agent-launch.ts";
import { typeErrors } from "./type-errors.ts";

const TIMEOUT_MS = 60_000;

// What the plugin build gives a plugin's sources: Svelte's runes, the DOM
// for its UI, Node for its backend.
const tsconfig = {
	compilerOptions: {
		target: "ES2024",
		lib: ["ES2024", "DOM", "DOM.Iterable"],
		module: "preserve",
		moduleResolution: "bundler",
		verbatimModuleSyntax: true,
		isolatedModules: true,
		allowImportingTsExtensions: true,
		noEmit: true,
		skipLibCheck: true,
		strict: true,
		types: [],
	},
	include: [
		"plugin/**/*.ts",
		"plugin/**/*.svelte",
		// What CSS imports are.
		"node_modules/@yaa/plugin-api/build-modules.d.ts",
	],
};

// The type errors in a plugin's sources, checked against what the app offers
// a plugin. A plugin's folder has no packages or settings of its own for
// that, so a copy is checked, beside a link to the app's.
export const checkTypes = async (
	dir: string,
	modulesDir: string,
): Promise<string[]> => {
	const workspace = await mkdtemp(join(tmpdir(), "yaa-types-"));
	try {
		const copy = join(workspace, "plugin");
		await cp(dir, copy, {
			recursive: true,
			filter: (source) => !["node_modules", "dist"].includes(basename(source)),
		});
		const own = join(dir, "node_modules");
		// Junctions on Windows, which, unlike its links, need no privilege.
		if (existsSync(own)) {
			await symlink(own, join(copy, "node_modules"), "junction");
		}
		await symlink(modulesDir, join(workspace, "node_modules"), "junction");
		const config = join(workspace, "tsconfig.json");
		await writeFile(config, JSON.stringify(tsconfig));
		const { command, args, env } = nodeLaunch(
			join(modulesDir, "svelte-check/bin/svelte-check"),
			[
				...["--workspace", workspace, "--tsconfig", config],
				...["--output", "machine-verbose", "--threshold", "error"],
			],
			{},
		);
		const output = await new Promise<string>((resolve, reject) => {
			execFile(
				command,
				args,
				{
					env: { ...process.env, ...env },
					timeout: TIMEOUT_MS,
					maxBuffer: 16 * 1024 * 1024,
					windowsHide: true,
				},
				(error, stdout, stderr) => {
					// It exits with 1 when it finds errors. What it says on stderr
					// tells why a check did not run to its end.
					if (error === null || error.code === 1) resolve(stdout + stderr);
					else reject(error);
				},
			);
		});
		return typeErrors(output, copy, dir);
	} finally {
		await rm(workspace, { recursive: true, force: true });
	}
};
