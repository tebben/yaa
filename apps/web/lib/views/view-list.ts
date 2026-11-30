import type { ProjectViews, View } from "@yaa/contracts/views";
import { type DockPlacement, layoutKinds } from "@yaa/ui/dock";

// The grid each preset starts a view with (docs/spec/01-ui-layout-theming.md).
export const presets: ReadonlyMap<string, readonly DockPlacement[]> = new Map([
	[
		// Git on the left, the editor with the terminal under it, chat on the
		// right, after docs/design/mockups/Main.png.
		"code",
		[
			{ kind: "git" },
			{ kind: "editor", beside: { kind: "git", direction: "right" } },
			{ kind: "chat", beside: { kind: "editor", direction: "right" } },
			{ kind: "terminal", beside: { kind: "editor", direction: "below" } },
		],
	],
]);

// What a project starts with, before any view is saved.
export const firstViews: readonly View[] = [
	{ id: "code", name: "Code", preset: "code", layout: null },
];

export const placementsOf = ({ preset }: View): readonly DockPlacement[] =>
	(preset === null ? undefined : presets.get(preset)) ?? [];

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
