import type { Placement, ProjectViews, View } from "@yaa/contracts/views";
import { type DockColumn, layoutKinds } from "@yaa/ui/dock";

// A layout a view can start with.
export type Preset = {
	id: string;
	title: string;
	columns: readonly DockColumn[];
};

// A column of panels sharing its height equally.
const column = (width: number, ...kinds: string[]): DockColumn => ({
	width,
	panels: kinds.map((kind) => ({ kind, height: 1 })),
});

export const presets: readonly Preset[] = [
	{
		id: "code",
		title: "Code",
		columns: [
			{
				width: 145,
				panels: [
					{ kind: "files", height: 69 },
					{ kind: "git", height: 31 },
				],
			},
			{
				width: 517,
				panels: [
					{ kind: "editor", height: 82 },
					{ kind: "terminal", height: 18 },
				],
			},
			column(338, "chat"),
		],
	},
	{
		id: "review",
		title: "Review",
		columns: [
			{
				width: 250,
				panels: [
					{ kind: "git", height: 55 },
					{ kind: "pull-requests.request", height: 45 },
				],
			},
			column(480, "editor"),
			column(360, "review"),
		],
	},
	{
		id: "agent",
		title: "Agent",
		columns: [column(1, "chat"), column(1, "editor", "terminal")],
	},
];

// The name of a view made without one.
export const NEW_VIEW_NAME = "New view";

// What a project starts with, before any view is saved.
export const firstViews: readonly View[] = [
	{ id: "code", name: "Code", preset: "code", layout: null },
];

export const columnsOf = (view: View): readonly DockColumn[] =>
	presets.find(({ id }) => id === view.preset)?.columns ?? [];

// The kinds of the panels a view shows.
export const kindsOf = (view: View): readonly string[] => {
	const saved = view.layout === null ? undefined : layoutKinds(view.layout);
	return (
		saved ??
		columnsOf(view).flatMap(({ panels }) => panels.map(({ kind }) => kind))
	);
};

// The view a worktree shows: its last one while the project has it, else the
// first.
export const activeView = (
	{ views, active }: ProjectViews,
	worktree: string,
): View | undefined =>
	views.find(({ id }) => id === active[worktree]) ?? views[0];

// The kinds any of the project's views has.
export const kindsInViews = (views: readonly View[]): ReadonlySet<string> =>
	new Set(views.flatMap(kindsOf));

export const withLayout = (
	views: readonly View[],
	id: string,
	layout: string | null,
): readonly View[] =>
	views.map((view) => (view.id === id ? { ...view, layout } : view));

// The view with no layout and no memory of where its panels were, to start
// over.
export const cleared = (views: readonly View[], id: string): readonly View[] =>
	views.map((view) =>
		view.id === id
			? { id: view.id, name: view.name, preset: view.preset, layout: null }
			: view,
	);

// The view told where a panel of the kind stood when it closed.
export const withPlacement = (
	views: readonly View[],
	id: string,
	kind: string,
	placement: Placement,
): readonly View[] =>
	views.map((view) =>
		view.id === id
			? { ...view, placements: { ...view.placements, [kind]: placement } }
			: view,
	);

// The first view that has a panel of the kind.
export const firstViewWith = (
	views: readonly View[],
	kind: string,
): View | undefined => views.find((view) => kindsOf(view).includes(kind));

// The view set to start over with a preset, which also names a view that has
// no name of its own yet.
export const withPreset = (
	views: readonly View[],
	id: string,
	preset: Preset,
): readonly View[] =>
	views.map((view) =>
		view.id === id
			? {
					...view,
					preset: preset.id,
					layout: null,
					name: view.name === NEW_VIEW_NAME ? preset.title : view.name,
				}
			: view,
	);

export const renamed = (
	views: readonly View[],
	id: string,
	name: string,
): readonly View[] =>
	views.map((view) => (view.id === id ? { ...view, name } : view));

// The view moved to the position, the others keeping their order.
export const moved = (
	views: readonly View[],
	id: string,
	position: number,
): readonly View[] => {
	const view = views.find((view) => view.id === id);
	if (view === undefined) return views;
	const rest = views.filter((other) => other !== view);
	return rest.toSpliced(position, 0, view);
};

// The list with a copy of the view after it, under the id.
export const duplicated = (
	views: readonly View[],
	id: string,
	copy: string,
): readonly View[] =>
	views.flatMap((view) =>
		view.id === id
			? [view, { ...view, id: copy, name: `${view.name} copy` }]
			: [view],
	);

// The view to show in place of one being deleted: the one before it, else the
// one after. None for a project's only view, which stays.
export const besideDeleted = (
	views: readonly View[],
	id: string,
): View | undefined => {
	const at = views.findIndex((view) => view.id === id);
	if (at < 0) return undefined;
	return views[at - 1] ?? views[at + 1];
};
