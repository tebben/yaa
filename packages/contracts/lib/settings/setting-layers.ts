import * as z from "zod";
import { fileProblem } from "../../file-problem.ts";

// Where a value can be set besides settings.json: for one project, or for
// one worktree, each in a file of its own in the app's config folder
// (docs/spec/11-platform-services.md). The most specific one set wins.
export const settingLayer = z.discriminatedUnion("kind", [
	z.object({ kind: z.literal("project"), id: z.string() }),
	z.object({ kind: z.literal("worktree"), id: z.string() }),
]);

export type SettingLayer = z.infer<typeof settingLayer>;

// What a project's or a worktree's file sets: only the settings it accepts,
// without defaults.
export const layerState = z.object({
	values: z.record(z.string(), z.unknown()),
	problems: z.array(fileProblem),
});

export type LayerState = z.infer<typeof layerState>;

// Where a value in use comes from, most specific first.
export type SettingOrigin = "worktree" | "project" | "app" | "default";

// The project and worktree a value is read for; neither for the app's own.
export type SettingsAt = { project?: string; worktree?: string };

type Layered = {
	// settings.json's values, defaults filled in.
	values: Readonly<Record<string, unknown>>;
	// The keys settings.json sets.
	set: readonly string[];
	projects: Readonly<Record<string, LayerState>>;
	worktrees: Readonly<Record<string, LayerState>>;
};

const own = (layer: LayerState | undefined, key: string) =>
	layer !== undefined && Object.hasOwn(layer.values, key);

// Every setting's value for the worktree and project: the worktree's
// file over the project's over settings.json over the defaults.
export const valuesAt = (
	state: Layered,
	{ project, worktree }: SettingsAt,
): Record<string, unknown> => ({
	...state.values,
	...(project === undefined ? {} : state.projects[project]?.values),
	...(worktree === undefined ? {} : state.worktrees[worktree]?.values),
});

// Which layer the value of `key` in use at the worktree and project comes
// from.
export const originAt = (
	state: Layered,
	key: string,
	{ project, worktree }: SettingsAt,
): SettingOrigin => {
	if (worktree !== undefined && own(state.worktrees[worktree], key)) {
		return "worktree";
	}
	if (project !== undefined && own(state.projects[project], key)) {
		return "project";
	}
	return state.set.includes(key) ? "app" : "default";
};
