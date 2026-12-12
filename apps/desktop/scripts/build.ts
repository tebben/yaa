// Production build: the renderer into dist/renderer, the Node bundles, and
// the built-in plugins (build-plugins.ts).
import { join } from "node:path";
import { build as bundle } from "esbuild";
import { build as buildRenderer } from "vite";
import { buildPlugins } from "./build-plugins.ts";
import { bundles, outDir, webRoot } from "./bundle.ts";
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
await buildPlugins();
