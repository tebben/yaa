import { mkdirSync, watch } from "node:fs";
import { errorData, type Logger } from "@yaa/contracts/log";
import type { Project } from "@yaa/contracts/projects";
import { type ThemeEntry, themeIds } from "@yaa/contracts/themes";
import type { MachineFiles } from "../machine/machine.ts";
import type { PluginManager } from "../plugins/plugins.ts";
import {
	projectThemeFolder,
	readThemeFolder,
	themeEntry,
} from "./theme-files.ts";

export type ThemesOptions = {
	// The app's themes folder, on this machine.
	appDir: string;
	appFiles: MachineFiles;
	projects(): readonly Project[];
	// The files of a project's machine.
	filesAt(dir: string): MachineFiles;
	plugins: Pick<PluginManager, "themeFiles">;
	log: Logger;
};

// One save can fire several events; the window reads the list once they stop.
const SETTLE_MS = 100;
// The window waits for the list before it wears a theme, so a project on a
// host that is slow to answer is left out rather than awaited.
const PROJECT_WAIT_MS = 2000;

// The theme files beyond the built-in ones (docs/spec/01-ui-layout-theming.md,
// Theming), read anew on each list. The app's folder is watched, so a saved
// theme shows at once; a project's is read when the window lists them.
export const createThemes = ({
	appDir,
	appFiles,
	projects,
	filesAt,
	plugins,
	log,
}: ThemesOptions) => {
	const listeners = new Set<() => void>();
	mkdirSync(appDir, { recursive: true });
	let timer: NodeJS.Timeout | undefined;
	const watcher = watch(appDir, () => {
		clearTimeout(timer);
		timer = setTimeout(() => {
			for (const listener of listeners) listener();
		}, SETTLE_MS);
	});
	watcher.on("error", (error) =>
		log.warn("watching the themes folder failed", errorData(error)),
	);

	// A project whose machine cannot be reached in time lists none.
	const projectThemes = async (project: Project): Promise<ThemeEntry[]> => {
		const { dir, origin, idOf } = projectThemeFolder(project);
		let timer: NodeJS.Timeout | undefined;
		const late = new Promise<never>((_, reject) => {
			timer = setTimeout(
				() => reject(new Error(`no answer within ${PROJECT_WAIT_MS}ms`)),
				PROJECT_WAIT_MS,
			);
		});
		try {
			return await Promise.race([
				readThemeFolder(filesAt(project.path), dir, origin, idOf),
				late,
			]);
		} catch (error) {
			log.warn(`reading the themes in ${dir} failed`, errorData(error));
			return [];
		} finally {
			clearTimeout(timer);
		}
	};

	return {
		async list(): Promise<ThemeEntry[]> {
			const [app, perProject, fromPlugins] = await Promise.all([
				readThemeFolder(appFiles, appDir, { kind: "app" }, themeIds.app),
				Promise.all(projects().map(projectThemes)),
				plugins.themeFiles(),
			]);
			return [
				...app,
				...perProject.flat(),
				...fromPlugins.map((found) => {
					const id = themeIds.plugin(found.plugin, found.path);
					const origin = { kind: "plugin" as const, plugin: found.plugin };
					return "text" in found
						? themeEntry(id, origin, found.file, found.text)
						: {
								id,
								origin,
								file: found.file,
								theme: null,
								problem: found.unreadable,
							};
				}),
			];
		},
		// A file in the app's folder changed.
		onChange(listener: () => void) {
			listeners.add(listener);
		},
	};
};

export type Themes = ReturnType<typeof createThemes>;
