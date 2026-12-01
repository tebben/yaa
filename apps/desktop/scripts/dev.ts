// Dev mode: the Vite dev server for the renderer, esbuild watchers for main,
// preload, core, plugin host and the dev-only plugin watcher, and an Electron
// process restarted after each rebuild. Built-in plugins are built once at
// start and then rebuilt incrementally on change by the plugin watcher
// (docs/spec/03-plugins.md).
// A data folder without a database gets the demo project; --fresh removes this
// worktree's dev data first, to get it again. Other arguments are passed to
// Electron: pnpm run dev --remote-debugging-port=9222

import { type ChildProcess, spawn } from "node:child_process";
import { rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { devInstance } from "@yaa/contracts/dev-instance";
import { buildPlugin } from "@yaa/plugin-build";
import { type BuildOptions, context, type Plugin } from "esbuild";
import { createServer } from "vite";
import { bundles, outDir, pluginDirs, pluginsRoot, webRoot } from "./bundle.ts";
import { seedDemo } from "./demo/seed.ts";
import { devDataDir } from "./dev-data.ts";

const fresh = process.argv.includes("--fresh");
const electronArgs = process.argv.slice(2).filter((arg) => arg !== "--fresh");
const named = electronArgs
	.find((arg) => arg.startsWith("--user-data-dir="))
	?.slice("--user-data-dir=".length);
// Only the folder that is dev mode's own is ever removed.
if (fresh && named !== undefined) {
	throw new Error("--fresh does not remove a folder named by --user-data-dir");
}
// A relative one is relative to this process's folder, as Electron's is.
const dataDir = named === undefined ? devDataDir() : resolve(named);
if (fresh) await rm(dataDir, { recursive: true, force: true });
if (await seedDemo(dataDir)) console.log(`Seeded the demo in ${dataDir}`);

await Promise.all(pluginDirs().map(buildPlugin));

const server = await createServer({
	root: webRoot,
	configFile: join(webRoot, "vite.config.ts"),
	server: { port: devInstance(process.env["YAA_WORKTREE_INDEX"]).port },
});
await server.listen();
const devServerUrl = server.resolvedUrls?.local[0];
if (devServerUrl === undefined) throw new Error("Vite did not report a URL");

let electron: ChildProcess | undefined;
let restartTimer: NodeJS.Timeout | undefined;

const startElectron = () => {
	const args = [join(outDir, "main.js"), ...electronArgs];
	const child = spawn("electron", args, {
		stdio: "inherit",
		env: {
			...process.env,
			YAA_DEV: "1",
			YAA_DEV_SERVER_URL: devServerUrl,
			YAA_PLUGINS_DIR: pluginsRoot,
			YAA_PLUGIN_WATCHER: join(outDir, "plugin-watcher.js"),
		},
	});
	child.on("exit", (code, signal) => {
		// Closed by the user, not by a restart: end dev mode too.
		if (electron === child && signal === null) {
			void server.close();
			process.exit(code ?? 0);
		}
	});
	electron = child;
};

const restartElectron = () => {
	const previous = electron;
	electron = undefined;
	if (previous === undefined || previous.exitCode !== null) startElectron();
	else {
		previous.once("exit", startElectron);
		previous.kill();
	}
};

// The bundles finish in quick succession: restart once after them.
const restartOnBuild: Plugin = {
	name: "restart-electron",
	setup(build) {
		build.onEnd((result) => {
			if (result.errors.length > 0) return;
			clearTimeout(restartTimer);
			restartTimer = setTimeout(restartElectron, 50);
		});
	},
};

// Dev-only incremental plugin watcher, never built for production.
const pluginWatcherBundle: BuildOptions = {
	entryPoints: {
		"plugin-watcher": fileURLToPath(
			import.meta.resolve("@yaa/plugin-build/watch"),
		),
	},
	bundle: true,
	platform: "node",
	target: "node24",
	format: "esm",
	outdir: outDir,
	external: ["esbuild", "svelte", "svelte/*"],
	sourcemap: "linked",
	logLevel: "warning",
};

const contexts = await Promise.all(
	[...bundles, pluginWatcherBundle].map((options) =>
		context({ ...options, plugins: [restartOnBuild] }),
	),
);
await Promise.all(contexts.map((ctx) => ctx.watch()));
