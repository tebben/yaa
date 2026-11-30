import type { DockDirection, PanelKind } from "@yaa/ui/dock";
import type { Command } from "../commands/index.ts";
import type { PaletteSource } from "../palette/index.ts";
import { panelPicker } from "./panel-picker.ts";
import type { ViewActions } from "./view-actions.ts";
import type { ViewsController } from "./views.svelte.ts";

// How many views have a key of their own.
export const NUMBERED_VIEWS = 9;

type ViewCommandsOptions = {
	views: ViewsController;
	// The worktree whose grid is on screen, if one is.
	onScreen(): string | undefined;
	// Opens the palette on a list to pick from.
	pick(source: PaletteSource): void;
	actions: ViewActions;
};

const sides: readonly DockDirection[] = ["left", "right", "up", "down"];

const phrases: Record<DockDirection, string> = {
	left: "to the left",
	right: "to the right",
	up: "above",
	down: "below",
};

// Showing a worktree's views, and the layout of the one on screen. A
// numbered command is named after the view at its place.
export const viewCommands = ({
	views,
	onScreen,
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
	const picker = (
		worktree: string,
		options: Pick<
			Parameters<typeof panelPicker>[0],
			"label" | "placeholder" | "accept" | "preview"
		>,
	) =>
		pick(
			panelPicker({
				...options,
				kinds: views.kinds,
				views: views.of(worktree),
				open: views.docks.get(worktree)?.open ?? [],
			}),
		);
	// Picks a panel to add on a side of the focused one, which the picker
	// outlines and the arrows with Alt change.
	const split = (worktree: string, side: DockDirection) => {
		const dock = views.docks.get(worktree);
		if (dock === undefined) return;
		let to = side;
		picker(worktree, {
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
		command("panel.add", "Add panel", (worktree) => split(worktree, "right")),
		...sides.map((side) =>
			command(
				`panel.split.${side}`,
				`Add a panel ${phrases[side]}`,
				(worktree) => split(worktree, side),
			),
		),
		command("panel.goTo", "Go to panel", (worktree) =>
			picker(worktree, {
				label: "Go to panel",
				placeholder: "Go to a panel",
				accept: (kind) => views.goTo(worktree, kind),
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
	];
};

// One command per panel kind that goes to it, in whichever view it is, once
// the kinds plugins contribute are known.
export const panelCommands = (
	kinds: ReadonlyMap<string, PanelKind>,
	{ views, onScreen }: Pick<ViewCommandsOptions, "views" | "onScreen">,
): Command[] =>
	[...kinds].map(([kind, { title, icon }]) => ({
		id: `panel.show.${kind}`,
		title: `Go to ${title} panel`,
		category: "Panel",
		icon,
		enabled: () => onScreen() !== undefined,
		run: () => {
			const worktree = onScreen();
			if (worktree !== undefined) views.goTo(worktree, kind);
		},
	}));
