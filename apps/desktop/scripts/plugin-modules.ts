// Gathers into dist/plugin-modules/node_modules what the app needs to build
// and check a user's plugin (docs/spec/03-plugins.md): the packages a plugin
// may import, and the type checker, each with what it depends on. A build
// reads svelte and @yaa/ui from the running app; their copies here are for
// their types.
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { cp, rm } from "node:fs/promises";
import { basename, dirname, join, relative, sep } from "node:path";
import { z } from "zod";
import { outDir } from "./bundle.ts";

const repository = join(import.meta.dirname, "../../..");
// Each by a folder that depends on it.
const offered: readonly [from: string, name: string][] = [
	["plugins/hello", "@yaa/plugin-api"],
	["plugins/hello", "@yaa/ui"],
	["packages/plugin-api", "@yaa/contracts"],
	["plugins/chat", "@yaa/commands"],
	["plugins/chat", "@yaa/syntax"],
	["packages/ui", "@lucide/svelte"],
	["packages/ui", "svelte"],
	[".", "svelte-check"],
	[".", "typescript"],
];

const names = z.record(z.string(), z.string()).default({});
const packageJson = z.object({ dependencies: names, peerDependencies: names });

// The package's folder as Node would find it from `from`.
const locate = (from: string, name: string): string | undefined => {
	for (let dir = from; dir !== dirname(dir); dir = dirname(dir)) {
		const found = join(dir, "node_modules", name);
		if (existsSync(found)) return realpathSync(found);
	}
	return undefined;
};

const packages = new Map<string, string>();
const gather = (from: string, name: string) => {
	const folder = locate(from, name);
	if (folder === undefined) {
		throw new Error(`${name} is not installed for ${from}`);
	}
	const gathered = packages.get(name);
	if (gathered === folder) return;
	if (gathered !== undefined) {
		throw new Error(`Two versions of ${name}: ${gathered} and ${folder}`);
	}
	packages.set(name, folder);
	const { dependencies, peerDependencies } = packageJson.parse(
		JSON.parse(readFileSync(join(folder, "package.json"), "utf8")),
	);
	for (const dependency of Object.keys(dependencies)) {
		gather(folder, dependency);
	}
	// An optional peer may well not be installed.
	for (const peer of Object.keys(peerDependencies)) {
		if (locate(folder, peer) !== undefined) gather(folder, peer);
	}
};

export const gatherPluginModules = async () => {
	for (const [from, name] of offered) gather(join(repository, from), name);
	const target = join(outDir, "plugin-modules");
	await rm(target, { recursive: true, force: true });
	await Promise.all(
		[...packages].map(([name, folder]) =>
			cp(folder, join(target, "node_modules", name), {
				recursive: true,
				filter: (source) => {
					const [first] = relative(folder, source).split(sep);
					return first !== "node_modules" && basename(source) !== "tests";
				},
			}),
		),
	);
};
