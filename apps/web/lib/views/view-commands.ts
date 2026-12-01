import type { PanelScope } from "@yaa/contracts/plugin-manifest";
import type { View } from "@yaa/contracts/views";
import type { DockController, DockDirection, PanelKind } from "@yaa/ui/dock";
import type { Command } from "../commands/index.ts";
import type { OverviewController } from "../overview/index.ts";
import type { PaletteSource } from "../palette/index.ts";
import { panelPicker } from "./panel-picker.ts";
import type { ViewActions } from "./view-actions.ts";
import type { ViewsController } from "./views.svelte.ts";

// How many views have a key of their own.
export const NUMBERED_VIEWS = 9;

export type PanelEntry = Pick<PanelKind, "title" | "icon"> & {
	scopes: readonly PanelScope[];
};

type ViewCommandsOptions = {
	views: ViewsController;
	// The worktree whose grid is on screen, if one is.
	onScreen(): string | undefined;
	overview: OverviewController;
	// The project whose overview is on screen, if one is.
	overviewOnScreen(): string | undefined;
	// Opens the palette on a list to pick from.
	pick(source: PaletteSource): void;
	actions: ViewActions;
};

type ActiveGrid = {
	dock: DockController;
	kinds: ReadonlyMap<string, PanelKind>;
	views: readonly View[];
	goTo(kind: string): void;
};

const sides: readonly DockDirection[] = ["left", "right", "up", "down"];

const phrases: Record<DockDirection, string> = {
	left: "to the left",
	right: "to the right",
	up: "above",
	down: "below",
};

// Showing a worktree's views, and the layout of whichever grid (worktree view
// or project overview) is on screen. A numbered view command is named after
// the view at its place.
export const viewCommands = ({
	views,
	onScreen,
	overview,
	overviewOnScreen,
	pick,
	actions,
}: ViewCommandsOptions): Command[] => {
	const command = (
		id: string,
		title: string,
		run: (worktree: string) => void,
	): Command => ({
		id,
		title,
		category: "View",
		enabled: () => onScreen() !== undefined,
		run: () => {
			const worktree = onScreen();
			if (worktree !== undefined) run(worktree);
		},
	});
	// A command on the view on screen, told its id and position.
	const onView = (
		id: string,
		title: string,
		run: (worktree: string, view: string, position: number) => void,
	) =>
		command(id, title, (worktree) => {
			const view = views.current(worktree);
			if (view === undefined) return;
			run(worktree, view.id, views.of(worktree).indexOf(view));
		});
	const nameAt = (position: number) => {
		const worktree = onScreen();
		return worktree === undefined
			? undefined
			: views.of(worktree)[position]?.name;
	};
	const activeGrid = (): ActiveGrid | undefined => {
		const worktree = onScreen();
		if (worktree !== undefined) {
			const dock = views.docks.get(worktree);
			return (
				dock && {
					dock,
					kinds: views.kinds,
					views: views.of(worktree),
					goTo: (kind) => views.goTo(worktree, kind),
				}
			);
		}
		const project = overviewOnScreen();
		if (project !== undefined) {
			const dock = overview.docks.get(project);
			return (
				dock && {
					dock,
					kinds: overview.kinds,
					views: [],
					goTo: (kind) => overview.goTo(project, kind),
				}
			);
		}
		return undefined;
	};
	const gridCommand = (
		id: string,
		title: string,
		run: (grid: ActiveGrid) => void,
	): Command => ({
		id,
		title,
		category: "View",
		enabled: () => activeGrid() !== undefined,
		run: () => {
			const grid = activeGrid();
			if (grid !== undefined) run(grid);
		},
	});
	const picker = (
		grid: ActiveGrid,
		options: Pick<
			Parameters<typeof panelPicker>[0],
			"label" | "placeholder" | "accept" | "preview"
		>,
	) =>
		pick(
			panelPicker({
				...options,
				kinds: grid.kinds,
				views: grid.views,
				open: grid.dock.open,
			}),
		);
	// Picks a panel to add on a side of the focused one, which the picker
	// outlines and the arrows with Alt change.
	const split = (grid: ActiveGrid, side: DockDirection) => {
		const { dock } = grid;
		let to = side;
		picker(grid, {
			label: "Add panel",
			placeholder: `Add a panel ${phrases[side]}; Alt and an arrow change the side`,
			accept: (kind) => dock.split(kind, to),
			preview: {
				side,
				show(title, next) {
					to = next;
					dock.preview({ title, side: next });
				},
				end: () => dock.preview(),
			},
		});
	};
	return [
		gridCommand("panel.add", "Add panel", (grid) => split(grid, "right")),
		...sides.map((side) =>
			gridCommand(
				`panel.split.${side}`,
				`Add a panel ${phrases[side]}`,
				(grid) => split(grid, side),
			),
		),
		gridCommand("panel.goTo", "Go to panel", (grid) =>
			picker(grid, {
				label: "Go to panel",
				placeholder: "Go to a panel",
				accept: grid.goTo,
			}),
		),
		...Array.from({ length: NUMBERED_VIEWS }, (_, position): Command => {
			const number = position + 1;
			return {
				...command(`view.show.${number}`, `Show view ${number}`, (worktree) =>
					views.showAt(worktree, position),
				),
				enabled: () => nameAt(position) !== undefined,
				label: () => nameAt(position),
			};
		}),
		command("view.back", "Show the previous view", views.back),
		command("view.new", "New view", actions.create),
		onView("view.rename", "Rename view", (worktree, id) =>
			actions.rename(worktree, id),
		),
		onView("view.duplicate", "Duplicate view", actions.duplicate),
		onView("view.moveLeft", "Move view left", (worktree, id, at) => {
			if (at > 0) actions.move(worktree, id, at - 1);
		}),
		onView("view.moveRight", "Move view right", (worktree, id, at) =>
			actions.move(worktree, id, at + 1),
		),
		onView("view.delete", "Delete view", actions.remove),
		{
			id: "view.restore",
			title: "Undo deleting the view",
			category: "View",
			enabled: () => views.deleted !== undefined,
			run: views.restore,
		},
		onView("layout.reset", "Reset view layout", actions.reset),
		{
			id: "overview.reset",
			title: "Reset overview layout",
			category: "Project",
			enabled: () => overviewOnScreen() !== undefined,
			run: () => {
				const project = overviewOnScreen();
				if (project !== undefined) overview.reset(project);
			},
		},
	];
};

// One command per panel kind that goes to it in the grid on screen (a
// worktree view or the project overview).
export const panelCommands = (
	panels: ReadonlyMap<string, PanelEntry>,
	{
		views,
		onScreen,
		overview,
		overviewOnScreen,
	}: Pick<
		ViewCommandsOptions,
		"views" | "onScreen" | "overview" | "overviewOnScreen"
	>,
): Command[] =>
	[...panels].map(([kind, { title, icon, scopes }]) => {
		const target = () => {
			const worktree = onScreen();
			if (worktree !== undefined && scopes.includes("worktree")) {
				return () => views.goTo(worktree, kind);
			}
			const project = overviewOnScreen();
			if (project !== undefined && scopes.includes("project")) {
				return () => overview.goTo(project, kind);
			}
			return undefined;
		};
		return {
			id: `panel.show.${kind}`,
			title: `Go to ${title} panel`,
			category: "Panel",
			icon,
			enabled: () => target() !== undefined,
			run: () => target()?.(),
		};
	});
