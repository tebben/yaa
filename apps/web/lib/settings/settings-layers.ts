import type { Project } from "@yaa/contracts/projects";
import type {
	SettingChange,
	SettingLayer,
	SettingOrigin,
	SettingsAt,
	SettingsState,
} from "@yaa/contracts/settings";

// Which file the settings screen shows and writes: settings.json, a
// project's, or a worktree's (docs/spec/11-platform-services.md).
export type SettingsScope = "app" | "project" | "worktree";

export const SCOPES: readonly SettingsScope[] = ["app", "project", "worktree"];

// The project and worktree the screen's scope is at, as far as it reaches.
export type ScopePlace = {
	project: Pick<Project, "id" | "name"> | undefined;
	worktree: { id: string; branch: string } | undefined;
};

export const scopeAt = (
	scope: SettingsScope,
	place: ScopePlace,
): SettingsAt => ({
	...(scope !== "app" && place.project !== undefined
		? { project: place.project.id }
		: {}),
	...(scope === "worktree" && place.worktree !== undefined
		? { worktree: place.worktree.id }
		: {}),
});

// The file a scope writes to; none for the app's, settings.json, or for a
// scope with nothing to be at.
export const scopeLayer = (
	scope: SettingsScope,
	place: ScopePlace,
): SettingLayer | undefined => {
	if (scope === "project" && place.project !== undefined) {
		return { kind: "project", id: place.project.id };
	}
	if (scope === "worktree" && place.worktree !== undefined) {
		return { kind: "worktree", id: place.worktree.id };
	}
	return undefined;
};

// The narrower of two scopes: the screen's own, kept to what a page's
// settings reach, so a page only the app sets shows the app's values.
export const narrowerScope = (
	scope: SettingsScope,
	reach: SettingsScope,
): SettingsScope =>
	SCOPES.indexOf(scope) <= SCOPES.indexOf(reach) ? scope : reach;

// The state with a change sent to core and not yet written, so the screen
// shows it at once. In settings.json a change always has a value, the
// default to reset one.
export const withChange = (
	state: SettingsState,
	{ key, value, layer }: SettingChange,
): SettingsState => {
	if (layer === undefined) {
		return {
			...state,
			values: { ...state.values, [key]: value },
			set: state.set.includes(key) ? state.set : [...state.set, key],
		};
	}
	const group = layer.kind === "project" ? "projects" : "worktrees";
	const before = state[group][layer.id];
	const { [key]: _old, ...rest } = before?.values ?? {};
	return {
		...state,
		[group]: {
			...state[group],
			[layer.id]: {
				values: value === undefined ? rest : { ...rest, [key]: value },
				problems: before?.problems ?? [],
			},
		},
	};
};

// The project a worktree is in, and the worktree.
export const placeOf = (
	projects: readonly Project[],
	worktree: string | undefined,
): ScopePlace => {
	for (const project of projects) {
		const found = project.worktrees.find(({ id }) => id === worktree);
		if (found !== undefined) {
			return {
				project: { id: project.id, name: project.name },
				worktree: { id: found.id, branch: found.branch },
			};
		}
	}
	return { project: undefined, worktree: undefined };
};

// A row of the settings screen's details: a layer and the value it has
// for the selected setting, none where it sets none.
export type DetailLayer = {
	layer: SettingOrigin;
	title: string;
	// The project's name or the worktree's branch.
	name?: string;
	// The file the layer keeps it in, or that yaa has it built in.
	where: string;
	value: { value: unknown } | undefined;
	// Whether it is the value in use at the scope.
	inUse: boolean;
};

type DetailOptions = {
	scope: SettingsScope;
	place: ScopePlace;
	// The folder of settings.json.
	dir: string;
	// What each file sets, where it sets it.
	values: Record<
		"worktree" | "project" | "app",
		{ value: unknown } | undefined
	>;
	fallback: unknown;
	origin: SettingOrigin;
	// The most specific layer that may set it, from its spec.
	reach: SettingsScope;
};

// The layers a setting's value comes from at the scope, most specific
// first: those the scope reaches, then settings.json and the default.
export const detailLayers = ({
	scope,
	place,
	dir,
	values,
	fallback,
	origin,
	reach,
}: DetailOptions): DetailLayer[] => {
	const rows: DetailLayer[] = [];
	const reaches = (layer: SettingsScope) =>
		SCOPES.indexOf(narrowerScope(scope, reach)) >= SCOPES.indexOf(layer);
	if (reaches("worktree") && place.worktree !== undefined) {
		rows.push({
			layer: "worktree",
			title: "Worktree",
			name: place.worktree.branch,
			where: `${dir}/worktrees/${place.worktree.id}.json`,
			value: values.worktree,
			inUse: origin === "worktree",
		});
	}
	if (reaches("project") && place.project !== undefined) {
		rows.push({
			layer: "project",
			title: "Project",
			name: place.project.name,
			where: `${dir}/projects/${place.project.id}.json`,
			value: values.project,
			inUse: origin === "project",
		});
	}
	rows.push(
		{
			layer: "app",
			title: "App",
			where: `${dir}/settings.json`,
			value: values.app,
			inUse: origin === "app",
		},
		{
			layer: "default",
			title: "Default",
			where: "Built into yaa",
			value: { value: fallback },
			inUse: origin === "default",
		},
	);
	return rows;
};

// The layer whose value applies once the one in use is reset: the next that
// sets one, else the default.
export const layerBelow = (
	rows: readonly DetailLayer[],
): DetailLayer | undefined =>
	rows
		.slice(rows.findIndex(({ inUse }) => inUse) + 1)
		.find(({ layer, value }) => layer === "default" || value !== undefined);
