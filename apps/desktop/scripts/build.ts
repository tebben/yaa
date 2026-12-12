// Production build: the renderer into dist/renderer, the Node bundles, and
// the built-in plugins with only the files they run from: into dist/plugins,
// which the packages ship, and the dev-only ones into dist/dev-plugins, which
// the smoke test hands to the app.
import { cp, rm } from "node:fs/promises";
import { basename, join } from "node:path";
import { buildPlugin, builtFiles } from "@yaa/plugin-build";
import { build as bundle } from "esbuild";
import { build as buildRenderer } from "vite";
import { bundles, outDir, pluginDirs, webRoot } from "./bundle.ts";
import { gatherPluginModules } from "./plugin-modules.ts";

await buildRenderer({
	root: webRoot,
	configFile: join(webRoot, "vite.config.ts"),
	build: { outDir: join(outDir, "renderer"), emptyOutDir: true },
});
await Promise.all(
	bundles.map((options) => bundle({ ...options, minify: true })),
);
await gatherPluginModules();
await Promise.all(
	["plugins", "dev-plugins"].map((name) =>
		rm(join(outDir, name), { recursive: true, force: true }),
	),
);
await Promise.all(
	pluginDirs().map(async (dir) => {
		const manifest = await buildPlugin(dir);
		const target = join(
			outDir,
			manifest.devOnly ? "dev-plugins" : "plugins",
			basename(dir),
		);
		await Promise.all(
			(await builtFiles(dir, manifest)).map((file) =>
				cp(join(dir, file), join(target, file)),
			),
		);
	}),
);
