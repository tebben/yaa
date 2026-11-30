import type { ProjectViews, View } from "@yaa/contracts/views";
import { type DockPlacement, layoutKinds } from "@yaa/ui/dock";

// A layout a view can start with: columns of panels, left to right, each from
// the top down.
export type Preset = {
	id: string;
	title: string;
	columns: readonly (readonly string[])[];
};

export const presets: readonly Preset[] = [
	{
		// After docs/design/mockups/Main.png.
		id: "code",
		title: "Code",
		columns: [["git"], ["editor", "terminal"], ["chat"]],
	},
	{ id: "review", title: "Review", columns: [["git"], ["editor"], ["chat"]] },
	{ id: "agent", title: "Agent", columns: [["chat"], ["editor", "terminal"]] },
];

// The first panel of each column beside the one before, then each column's
// others under one another.
const placements = ({ columns }: Preset): DockPlacement[] => [
	...columns.flatMap(([kind], index): DockPlacement[] => {
		if (kind === undefined) return [];
		const left = columns[index - 1]?.[0];
		return [
			left === undefined
				? { kind }
				: { kind, beside: { kind: left, direction: "right" } },
		];
	}),
	...columns.flatMap((column) =>
		column.slice(1).map(
			(kind, index): DockPlacement => ({
				kind,
				beside: { kind: column[index] ?? kind, direction: "below" },
			}),
		),
	),
];

// The name of a view made without one.
export const NEW_VIEW_NAME = "New view";

// What a project starts with, before any view is saved.
export const firstViews: readonly View[] = [
	{ id: "code", name: "Code", preset: "code", layout: null },
];

export const placementsOf = (view: View): readonly DockPlacement[] => {
	const preset = presets.find(({ id }) => id === view.preset);
	return preset ? placements(preset) : [];
};

// The kinds of the panels a view shows.
export const kindsOf = (view: View): readonly string[] => {
	const saved = view.layout === null ? undefined : layoutKinds(view.layout);
	return saved ?? placementsOf(view).map(({ kind }) => kind);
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
