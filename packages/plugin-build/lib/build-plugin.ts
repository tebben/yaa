import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, extname, join } from "node:path";
import {
	type PluginManifest,
	pluginManifest,
} from "@yaa/contracts/plugin-manifest";
import { svelteVersionExport } from "@yaa/contracts/plugin-ui";
import { type BuildOptions, build, type OutputFile } from "esbuild";
import { VERSION } from "svelte/compiler";
import { sharedModulesPlugin } from "./shared-modules-plugin.ts";
import { createSveltePlugin } from "./svelte-plugin.ts";
import { workerPlugin } from "./worker-plugin.ts";

// The sources the build reads, at the plugin folder's root.
export const BACKEND_SOURCE = "main.ts";
export const AGENT_SOURCE = "agent.ts";
export const UI_SOURCE = "ui.ts";

export const readManifest = async (dir: string): Promise<PluginManifest> =>
	pluginManifest.parse(
		JSON.parse(await readFile(join(dir, "plugin.json"), "utf8")),
	);

// Bundled CommonJS code reaches Node's modules through `require`, which an
// ES module does not have by itself.
const REQUIRE_BANNER = [
	'import { createRequire as yaaCreateRequire } from "node:module";',
	"const require = yaaCreateRequire(import.meta.url);",
].join("\n");

// A plugin outside this repository has no packages of its own for what the
// app offers it, so those are looked up in `modulesDir`.
const lookUp = (modulesDir: string | undefined) =>
	modulesDir === undefined ? {} : { nodePaths: [modulesDir] };

export const nodeBuildOptions = (
	dir: string,
	source: string,
	out: string,
	modulesDir?: string,
): BuildOptions => ({
	...lookUp(modulesDir),
	entryPoints: [join(dir, source)],
	banner: { js: REQUIRE_BANNER },
	outfile: join(dir, out),
	bundle: true,
	platform: "node",
	format: "esm",
	target: "node24",
	// Its own file beside the module, for a debugger to find, which the app
	// does not copy: inline, it was most of each module.
	sourcemap: "linked",
	write: false,
	metafile: true,
	logLevel: "silent",
});

export const uiBuildOptions = (
	dir: string,
	out: string,
	modulesDir?: string,
): BuildOptions => ({
	...lookUp(modulesDir),
	// The entry re-exports the plugin's UI module and stamps the Svelte
	// version it was compiled against; the loader runs it only on that one.
	stdin: {
		contents: [
			`export * from "./${UI_SOURCE}";`,
			`export const ${svelteVersionExport} = ${JSON.stringify(VERSION)};`,
		].join("\n"),
		resolveDir: dir,
		sourcefile: "ui-entry.ts",
		loader: "ts",
	},
	outdir: join(dir, dirname(out)),
	bundle: true,
	format: "esm",
	platform: "browser",
	target: "esnext",
	write: false,
	metafile: true,
	// A library the size of an editor is slow to load unminified.
	minify: true,
	// A plugin's styles may name fonts, which go into its CSS file.
	loader: { ".ttf": "dataurl" },
	plugins: [sharedModulesPlugin, createSveltePlugin(), workerPlugin],
	logLevel: "silent",
});

export type PlannedWrite = { path: string; contents: Uint8Array };

// Extracts the JS and optional CSS writes from a UI build result.
export const planUiWrites = (
	dir: string,
	out: string,
	styles: string | undefined,
	outputFiles: readonly OutputFile[],
): PlannedWrite[] => {
	const css = outputFiles.find(({ path }) => extname(path) === ".css");
	const js = outputFiles.find(({ path }) => extname(path) === ".js");
	if (js === undefined) throw new Error("The UI build produced no module");
	if (css !== undefined && styles === undefined) {
		throw new Error(
			'The UI module has styles; declare their file in plugin.json, for example "styles": "dist/ui.css"',
		);
	}
	const writes: PlannedWrite[] = [
		{ path: join(dir, out), contents: js.contents },
	];
	if (styles !== undefined) {
		writes.push({
			path: join(dir, styles),
			contents: css?.contents ?? new Uint8Array(),
		});
	}
	return writes;
};

export const planNodeWrites = (
	dir: string,
	out: string,
	outputFiles: readonly OutputFile[],
): PlannedWrite[] => {
	const js = outputFiles.find(({ path }) => extname(path) === ".js");
	const map = outputFiles.find(({ path }) => extname(path) === ".map");
	if (js === undefined) throw new Error("The build produced no module");
	return [
		{ path: join(dir, out), contents: js.contents },
		...(map === undefined
			? []
			: [{ path: join(dir, `${out}.map`), contents: map.contents }]),
	];
};

const bytesEqual = (a: Uint8Array, b: Uint8Array): boolean => {
	if (a.byteLength !== b.byteLength) return false;
	for (let index = 0; index < a.byteLength; index += 1) {
		if (a[index] !== b[index]) return false;
	}
	return true;
};

// Writes each planned file atomically if its contents differ from disk,
// returning whether any file changed.
export const writeIfChanged = async (
	writes: readonly PlannedWrite[],
): Promise<boolean> => {
	let changed = false;
	for (const { path, contents } of writes) {
		const existing = await readFile(path).catch(() => undefined);
		if (existing !== undefined && bytesEqual(existing, contents)) continue;
		changed = true;
		await mkdir(dirname(path), { recursive: true });
		const temporary = `${path}.${process.pid}.${Date.now()}.tmp`;
		await writeFile(temporary, contents);
		await rename(temporary, path);
	}
	return changed;
};

// A module Node runs: the backend, or an agent process.
const buildNode = async (dir: string, source: string, out: string) => {
	const result = await build({
		...nodeBuildOptions(dir, source, out),
		logLevel: "warning",
	});
	await writeIfChanged(planNodeWrites(dir, out, result.outputFiles ?? []));
};

const buildUi = async (
	dir: string,
	out: string,
	styles: string | undefined,
) => {
	const result = await build({
		...uiBuildOptions(dir, out),
		logLevel: "warning",
	});
	await writeIfChanged(
		planUiWrites(dir, out, styles, result.outputFiles ?? []),
	);
};

// Builds a plugin folder's backend, UI and agent modules to the paths its
// manifest declares (docs/spec/03-plugins.md).
export const buildPlugin = async (dir: string): Promise<PluginManifest> => {
	const manifest = await readManifest(dir);
	await Promise.all([
		manifest.main === undefined
			? undefined
			: buildNode(dir, BACKEND_SOURCE, manifest.main),
		manifest.agent === undefined
			? undefined
			: buildNode(dir, AGENT_SOURCE, manifest.agent),
		manifest.ui === undefined
			? undefined
			: buildUi(dir, manifest.ui, manifest.styles),
	]);
	return manifest;
};

// The icons a manifest names, each once.
export const iconFiles = ({ contributes }: PluginManifest): string[] => {
	const {
		panels,
		commands,
		keyGroups,
		providers,
		sections,
		connectors,
		settings,
	} = contributes;
	const named = [
		...panels,
		...commands,
		...keyGroups,
		...providers,
		...sections,
		...connectors,
		settings,
	];
	return [...new Set(named.flatMap((entry) => entry?.icon ?? []))];
};

// The files a built plugin needs at run time, relative to its folder: what
// the build copies into the app.
export const builtFiles = (manifest: PluginManifest): string[] => [
	"plugin.json",
	...[manifest.main, manifest.ui, manifest.styles, manifest.agent].flatMap(
		(path) => (path === undefined ? [] : [path]),
	),
	...iconFiles(manifest),
];
