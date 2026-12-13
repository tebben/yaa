import { join } from "node:path";
import type { Project } from "@yaa/contracts/projects";
import {
	type ThemeEntry,
	type ThemeOrigin,
	themeFile,
	themeIds,
} from "@yaa/contracts/themes";
import type { MachineFiles } from "../machine/machine.ts";
import { issueProblems } from "../settings/issue-problems.ts";
import { parseJson } from "../settings/parse-json.ts";

// Where a project keeps its themes, read from its main checkout as
// `.yaa/worktree.json` is (docs/spec/01-ui-layout-theming.md, Theming).
export const PROJECT_THEMES = join(".yaa", "themes");

// One theme file as read: the theme it holds, or the first thing wrong with
// it.
export const themeEntry = (
	id: string,
	origin: ThemeOrigin,
	file: string,
	text: string | undefined,
): ThemeEntry => {
	const base = { id, origin, file };
	const parsed = parseJson(text);
	if (parsed.kind === "empty") {
		return { ...base, theme: null, problem: "The file is empty" };
	}
	if (parsed.kind === "invalid") {
		return { ...base, theme: null, problem: parsed.problem.message };
	}
	const checked = themeFile.safeParse(parsed.data);
	if (checked.success) return { ...base, theme: checked.data };
	const [first] = issueProblems([], checked.error);
	return {
		...base,
		theme: null,
		problem:
			first === undefined
				? "Not a theme file"
				: first.path.length === 0
					? first.message
					: `${first.path.join(".")}: ${first.message}`,
	};
};

// The theme files in a folder, by name; none when there is no folder.
export const readThemeFolder = async (
	files: MachineFiles,
	dir: string,
	origin: ThemeOrigin,
	idOf: (name: string) => string,
): Promise<ThemeEntry[]> => {
	const listed = (await files.list(dir)) ?? [];
	const names = listed
		.filter(({ name, kind }) => kind === "file" && name.endsWith(".json"))
		.map(({ name }) => name)
		.sort();
	return Promise.all(
		names.map(async (name) => {
			const file = join(dir, name);
			return themeEntry(
				idOf(name),
				origin,
				file,
				(await files.read(file))?.toString(),
			);
		}),
	);
};

export const projectThemeFolder = (project: Project) => ({
	dir: join(project.path, PROJECT_THEMES),
	origin: {
		kind: "project" as const,
		project: project.id,
		projectName: project.name,
	},
	idOf: (name: string) => themeIds.project(project.id, name),
});
