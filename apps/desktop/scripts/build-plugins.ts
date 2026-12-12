// Builds the built-in plugins with only the files they run from: into
// dist/plugins, which the packages ship, and the dev-only ones into
// dist/dev-plugins, which the smoke test hands to the app. Run alone, it
// makes what the smoke test of a package needs, as that run has no build.
import { cp, rm } from "node:fs/promises";
import { basename, join } from "node:path";
import { buildPlugin, builtFiles } from "@yaa/plugin-build";
import { outDir, pluginDirs } from "./bundle.ts";

export const buildPlugins = async () => {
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
};

if (import.meta.main) await buildPlugins();
