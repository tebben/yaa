// Gathers into dist/plugin-modules the packages a plugin may import that the
// app does not share with it at run time, with what they depend on. The app
// builds a user's plugin against these (docs/spec/03-plugins.md). Svelte and
// @yaa/ui a plugin reads from the running app; @yaa/ui's sources are here
// only for whoever writes a plugin to read.
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { cp, rm } from "node:fs/promises";
import { basename, dirname, join, relative, sep } from "node:path";
import { z } from "zod";
import { outDir } from "./bundle.ts";

const repository = join(import.meta.dirname, "../../..");
const shared: ReadonlySet<string> = new Set(["svelte", "@yaa/ui"]);
// Each by a folder that depends on it.
const offered: readonly [from: string, name: string][] = [
	["plugins/hello", "@yaa/plugin-api"],
	["packages/plugin-api", "@yaa/contracts"],
	["plugins/chat", "@yaa/commands"],
	["plugins/chat", "@yaa/syntax"],
	["packages/ui", "@lucide/svelte"],
];

const packageJson = z.object({
	dependencies: z.record(z.string(), z.string()).default({}),
});

// The package's folder as Node would find it from `from`.
const locate = (from: string, name: string): string => {
	for (let dir = from; dir !== dirname(dir); dir = dirname(dir)) {
		const found = join(dir, "node_modules", name);
		if (existsSync(found)) return realpathSync(found);
	}
	throw new Error(`${name} is not installed for ${from}`);
};

const packages = new Map<string, string>();
const gather = (from: string, name: string) => {
	if (shared.has(name)) return;
	const folder = locate(from, name);
	const gathered = packages.get(name);
	if (gathered === folder) return;
	if (gathered !== undefined) {
		throw new Error(`Two versions of ${name}: ${gathered} and ${folder}`);
	}
	packages.set(name, folder);
	const { dependencies } = packageJson.parse(
		JSON.parse(readFileSync(join(folder, "package.json"), "utf8")),
	);
	for (const dependency of Object.keys(dependencies)) {
		gather(folder, dependency);
	}
};

export const gatherPluginModules = async () => {
	for (const [from, name] of offered) gather(join(repository, from), name);
	packages.set("@yaa/ui", join(repository, "packages/ui"));
	const target = join(outDir, "plugin-modules");
	await rm(target, { recursive: true, force: true });
	await Promise.all(
		[...packages].map(([name, folder]) =>
			cp(folder, join(target, name), {
				recursive: true,
				filter: (source) => {
					const [first] = relative(folder, source).split(sep);
					return first !== "node_modules" && basename(source) !== "tests";
				},
			}),
		),
	);
};
