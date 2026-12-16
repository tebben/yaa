// esbuild settings for the Node-side bundles: Electron main, the preload
// (CommonJS, because sandboxed preloads cannot be ES modules) and the
// entries of the core, the plugin host and the knowledge base, which run
// in Node mode. Shared by build.ts and dev.ts.
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { BuildOptions } from "esbuild";

const desktop = join(import.meta.dirname, "..");
export const outDir = join(desktop, "dist");

const common: BuildOptions = {
	bundle: true,
	platform: "node",
	target: "node24",
	external: ["electron"],
	sourcemap: "linked",
	logLevel: "warning",
};

export const bundles: BuildOptions[] = [
	{
		...common,
		entryPoints: { main: join(desktop, "main.ts") },
		format: "esm",
		outdir: outDir,
		// Loaded from node_modules at run time: ripgrep's package finds its
		// binary beside itself (docs/decisions/0045-bundled-ripgrep.md), as
		// sqlite-vec finds its extension (docs/decisions/0132-kb-spike.md), and
		// electron-updater is CommonJS.
		external: ["electron", "@vscode/ripgrep", "sqlite-vec", "electron-updater"],
	},
	// Runs the core, the plugin host and the knowledge base with Node's
	// compile cache on.
	{
		...common,
		entryPoints: { boot: join(desktop, "boot.ts") },
		format: "esm",
		outdir: outDir,
	},
	{
		...common,
		entryPoints: { core: fileURLToPath(import.meta.resolve("@yaa/core/main")) },
		// Loaded from node_modules at run time: node-pty and the keyring are
		// native modules (docs/decisions/0019-native-modules-node-sqlite.md),
		// and cross-spawn is CommonJS, whose require of Node's modules an ES
		// module bundle cannot hold.
		external: ["electron", "node-pty", "@napi-rs/keyring", "cross-spawn"],
		format: "esm",
		outdir: outDir,
	},
	{
		...common,
		entryPoints: {
			"plugin-host": fileURLToPath(
				import.meta.resolve("@yaa/plugin-host/main"),
			),
		},
		external: ["electron", "cross-spawn"],
		format: "esm",
		outdir: outDir,
	},
	// The knowledge base's process (docs/spec/16-knowledge-base.md). It loads
	// @napi-rs/canvas, a native module, from node_modules to draw pages for
	// OCR, and yaml, which reads notes' front matter, as it is CommonJS that
	// requires Node's modules.
	{
		...common,
		entryPoints: { kb: fileURLToPath(import.meta.resolve("@yaa/kb/main")) },
		external: ["electron", "@napi-rs/canvas", "yaml"],
		format: "esm",
		outdir: outDir,
	},
	// Agents start it to reach yaa's tools.
	{
		...common,
		entryPoints: {
			"mcp-bridge": fileURLToPath(import.meta.resolve("@yaa/core/mcp-bridge")),
		},
		format: "esm",
		outdir: outDir,
	},
	// yaa-kb, the knowledge base's command line, which the app installs
	// (docs/spec/16-knowledge-base.md, Without yaa).
	{
		...common,
		entryPoints: {
			"yaa-kb": fileURLToPath(import.meta.resolve("@yaa/kb-cli/main")),
		},
		format: "esm",
		outdir: outDir,
	},
	// Core imports it to build and watch plugins.
	{
		...common,
		entryPoints: {
			"plugin-watcher": fileURLToPath(
				import.meta.resolve("@yaa/plugin-build/watch"),
			),
		},
		// esbuild finds its program from its own package, and the compiler goes
		// with it.
		external: ["esbuild", "svelte", "svelte/*"],
		format: "esm",
		outdir: outDir,
	},
	{
		...common,
		entryPoints: { preload: join(desktop, "preload.ts") },
		format: "cjs",
		outExtension: { ".js": ".cjs" },
		outdir: outDir,
	},
	// The app icon, copied: main draws notifications' icons from it.
	{
		entryPoints: { icon: join(desktop, "build/icon.png") },
		loader: { ".png": "copy" },
		outdir: outDir,
		logLevel: "warning",
	},
];

export const webRoot = join(desktop, "../web");

// The built-in plugins, one folder each, built beside their sources.
export const pluginsRoot = join(desktop, "../../plugins");

// Only folders with a plugin.json: a pull that removes a plugin leaves its
// ignored build output and node_modules behind.
export const pluginDirs = (): string[] =>
	readdirSync(pluginsRoot, { withFileTypes: true })
		.filter((entry) => entry.isDirectory())
		.map((entry) => join(pluginsRoot, entry.name))
		.filter((dir) => existsSync(join(dir, "plugin.json")));
