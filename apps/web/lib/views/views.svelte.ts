import type { Project } from "@yaa/contracts/projects";
import type { ProjectViews, View } from "@yaa/contracts/views";
import { createDock, type DockController, type PanelKind } from "@yaa/ui/dock";
import { SvelteMap } from "svelte/reactivity";
import type { CoreClient } from "../core-connection.ts";
import { createTimeout } from "../shell/timeout.svelte.ts";
import { migratePanelLayout } from "./panel-layout.ts";
import {
	activeView,
	besideDeleted,
	cleared,
	columnsOf,
	duplicated,
	firstViews,
	firstViewWith,
	kindsInViews,
	kindsOf,
	moved,
	type Preset,
	renamed,
	withLayout,
	withPlacement,
	withPreset,
} from "./view-list.ts";

// Dragging a sash changes the layout on every frame; save once it settles.
const SAVE_DELAY_MS = 500;
// How long deleting a view can be undone from the footer.
const UNDO_MS = 10_000;

type ViewsOptions = {
	client: CoreClient;
	// Every panel kind, the plugins' included.
	kinds: Promise<ReadonlyMap<string, PanelKind>>;
	fail(reason: unknown): void;
	// The user asked for a panel beside the focused one of the grid on screen.
	onSplit(): void;
};

// Each project's views, which its worktrees share, and one dock grid per
// worktree that shows one of them (docs/spec/02-worktrees.md). A worktree's
// dock is created the first time it opens and kept while the app runs, so
// switching back finds its panels as they were.
export const createViews = ({ client, kinds, fail, onSplit }: ViewsOptions) => {
	// By project, once core has answered.
	const lists = new SvelteMap<string, ProjectViews>();
	// By worktree.
	const docks = new SvelteMap<string, DockController>();
	const projects = new SvelteMap<string, string>();
	// By worktree: the view it showed before the one it shows.
	const previous = new Map<string, string>();
	const loading = new Map<string, Promise<void>>();
	const openingDocks = new Map<string, Promise<void>>();
	let available = $state.raw<ReadonlyMap<string, PanelKind>>(new Map());
	kinds.then((all) => {
		available = all;
	}, fail);
	const timers = new Map<string, ReturnType<typeof setTimeout>>();
	// The view deleted last, while that can be undone.
	let deleted = $state.raw<{
		worktree: string;
		view: View;
		position: number;
		shown: boolean;
	}>();
	const forget = createTimeout(() => {
		deleted = undefined;
	});

	const load = (project: string) => {
		let request = loading.get(project);
		if (request === undefined) {
			request = client.request("views.get", { project }).then(
				({ views, active }) => {
					lists.set(project, {
						views: views.length > 0 ? views : [...firstViews],
						active,
					});
				},
				(reason: unknown) => {
					loading.delete(project);
					throw reason;
				},
			);
			loading.set(project, request);
		}
		return request;
	};

	const listOf = (worktree: string) => {
		const project = projects.get(worktree);
		return project === undefined ? undefined : lists.get(project);
	};

	const current = (worktree: string): View | undefined => {
		const list = listOf(worktree);
		return list && activeView(list, worktree);
	};

	// Takes the new list of the worktree's project, and saves it.
	const change = (worktree: string, views: readonly View[]) => {
		const project = projects.get(worktree);
		const list = listOf(worktree);
		if (project === undefined || list === undefined) return;
		lists.set(project, { ...list, views: [...views] });
		clearTimeout(timers.get(project));
		timers.set(
			project,
			setTimeout(() => {
				timers.delete(project);
				const saved = lists.get(project)?.views;
				if (saved === undefined) return;
				client.request("views.save", { project, views: saved }).catch(fail);
			}, SAVE_DELAY_MS),
		);
	};

	// Shows the worktree's view in its dock, which must be on screen. Reads
	// the view, so an effect runs it again when the view changes.
	const sync = (worktree: string) => {
		const view = current(worktree);
		if (view === undefined) return;
		const { id, layout } = view;
		docks.get(worktree)?.load({
			id,
			source: layout,
			layout: layout === null ? undefined : migratePanelLayout(layout),
			columns: columnsOf(view),
			placements: view.placements,
		});
	};

	// Lets go of the panels the user took out of the worktree's views, once no
	// view has them. Panels another worktree took out only wait, so nothing
	// unsaved in them is lost.
	const release = (worktree: string, taken: readonly string[]) => {
		const list = listOf(worktree);
		if (list === undefined) return;
		const kept = kindsInViews(list.views);
		docks.get(worktree)?.release(taken.filter((kind) => !kept.has(kind)));
	};

	// Starts the view over with another list entry for it, and lets go of the
	// panels that leaves in no view.
	const restart = (worktree: string, id: string, next: readonly View[]) => {
		const view = listOf(worktree)?.views.find((view) => view.id === id);
		if (view === undefined) return;
		change(worktree, next);
		sync(worktree);
		release(worktree, kindsOf(view));
	};

	const show = (worktree: string, id: string) => {
		const project = projects.get(worktree);
		const list = listOf(worktree);
		const shown = current(worktree);
		if (project === undefined || list === undefined) return;
		if (shown?.id === id || !list.views.some((view) => view.id === id)) return;
		if (shown) previous.set(worktree, shown.id);
		lists.set(project, {
			...list,
			active: { ...list.active, [worktree]: id },
		});
		client.request("views.activate", { worktree, view: id }).catch(fail);
		sync(worktree);
	};

	// Shows the view that has a panel of the kind, when the one on screen has
	// none but another does; the dock adds the panel to a view no view has.
	const showViewWith = (worktree: string, kind: string) => {
		if (docks.get(worktree)?.open.includes(kind)) return;
		const view = firstViewWith(listOf(worktree)?.views ?? [], kind);
		if (view) show(worktree, view.id);
	};

	return {
		// Every panel kind; empty until the plugins have answered.
		get kinds() {
			return available;
		},
		// Updates available panel kinds across every open dock after a plugin
		// hot reload.
		setKinds(next: ReadonlyMap<string, PanelKind>) {
			available = next;
			for (const dock of docks.values()) dock.setKinds(next);
		},
		// Brings a panel into view wherever it is, for something to show in it.
		// With `takeOver` it becomes the active panel, for focus to move into.
		reveal(worktree: string, kind: string, takeOver: boolean) {
			showViewWith(worktree, kind);
			docks.get(worktree)?.show(kind, takeOver);
		},
		// Brings a panel into view wherever it is, and focuses it.
		goTo(worktree: string, kind: string) {
			showViewWith(worktree, kind);
			docks.get(worktree)?.goTo(kind);
		},
		// Starts the view on screen over with a preset.
		usePreset(worktree: string, preset: Preset) {
			const list = listOf(worktree);
			const view = current(worktree);
			if (list === undefined || view === undefined) return;
			restart(worktree, view.id, withPreset(list.views, view.id, preset));
		},
		// Created docks by worktree id.
		get docks(): ReadonlyMap<string, DockController> {
			return docks;
		},
		// Loads the project's views and makes the worktree's dock, once.
		open(worktree: string, project: string) {
			if (projects.has(worktree)) return;
			projects.set(worktree, project);
			const opening = Promise.all([load(project), kinds])
				.then(
					([, all]) => {
						if (!projects.has(worktree)) return;
						docks.set(
							worktree,
							createDock({
								kinds: available.size > 0 ? available : all,
								onChange: (view, layout) => {
									const list = listOf(worktree);
									if (list)
										change(worktree, withLayout(list.views, view, layout));
								},
								onClosed: (kind, placement) => {
									const list = listOf(worktree);
									const shown = current(worktree);
									if (list && shown && placement) {
										change(
											worktree,
											withPlacement(list.views, shown.id, kind, placement),
										);
									}
									release(worktree, [kind]);
								},
								onSplit,
							}),
						);
					},
					(reason: unknown) => {
						projects.delete(worktree);
						fail(reason);
					},
				)
				.finally(() => {
					if (openingDocks.get(worktree) === opening) {
						openingDocks.delete(worktree);
					}
				});
			openingDocks.set(worktree, opening);
		},
		whenOpen(worktree: string): Promise<void> {
			return openingDocks.get(worktree) ?? Promise.resolve();
		},
		// The worktree's views, in order; none until core has answered.
		of(worktree: string): readonly View[] {
			return listOf(worktree)?.views ?? [];
		},
		current,
		sync,
		show,
		// Shows the view at the position, counted from 0.
		showAt(worktree: string, position: number) {
			const view = listOf(worktree)?.views[position];
			if (view) show(worktree, view.id);
		},
		// Shows the view the worktree showed before.
		back(worktree: string) {
			const id = previous.get(worktree);
			if (id !== undefined) show(worktree, id);
		},
		// Gives a view its preset's layout again, or empties it.
		reset(worktree: string, id: string) {
			const list = listOf(worktree);
			if (list) restart(worktree, id, cleared(list.views, id));
		},
		// Adds a view at the end and shows it.
		create(worktree: string, name: string, preset: string | null) {
			const list = listOf(worktree);
			if (list === undefined) return;
			const id = crypto.randomUUID();
			change(worktree, [...list.views, { id, name, preset, layout: null }]);
			show(worktree, id);
		},
		rename(worktree: string, id: string, name: string) {
			const list = listOf(worktree);
			if (list) change(worktree, renamed(list.views, id, name));
		},
		move(worktree: string, id: string, position: number) {
			const list = listOf(worktree);
			if (list) change(worktree, moved(list.views, id, position));
		},
		duplicate(worktree: string, id: string) {
			const list = listOf(worktree);
			if (list === undefined) return;
			const copy = crypto.randomUUID();
			change(worktree, duplicated(list.views, id, copy));
			show(worktree, copy);
		},
		// Deletes a view, unless it is the project's only one. Its panels wait,
		// for undoing to find them as they were.
		remove(worktree: string, id: string) {
			const next = besideDeleted(listOf(worktree)?.views ?? [], id);
			if (next === undefined) return;
			const shown = current(worktree)?.id === id;
			if (shown) show(worktree, next.id);
			// Read again: leaving the view may have saved its latest layout.
			const views = listOf(worktree)?.views ?? [];
			const position = views.findIndex((view) => view.id === id);
			const view = views[position];
			if (view === undefined) return;
			change(
				worktree,
				views.filter((other) => other !== view),
			);
			deleted = { worktree, view, position, shown };
			forget.start(UNDO_MS);
		},
		// The name of the view that deleting can be undone for, if one can.
		get deleted(): string | undefined {
			return deleted?.view.name;
		},
		// The footer's Undo waits while the pointer or focus is on it.
		holdUndo: forget.hold,
		restore() {
			if (deleted === undefined) return;
			const { worktree, view, position, shown } = deleted;
			deleted = undefined;
			forget.cancel();
			const list = listOf(worktree);
			if (list === undefined) return;
			change(worktree, list.views.toSpliced(position, 0, view));
			if (shown) show(worktree, view.id);
		},
		// Drops the docks of worktrees that are gone or settled, and the views
		// of projects that are gone, with any save still to come: core dropped
		// them too.
		keep(listed: readonly Project[]) {
			const used = new Set(
				listed.flatMap(({ worktrees }) =>
					worktrees.flatMap(({ id, settled }) => (settled ? [] : [id])),
				),
			);
			for (const id of [...projects.keys()]) {
				if (used.has(id)) continue;
				docks.delete(id);
				openingDocks.delete(id);
				projects.delete(id);
				previous.delete(id);
			}
			const known = new Set(listed.map(({ id }) => id));
			for (const project of [...loading.keys()]) {
				if (known.has(project)) continue;
				loading.delete(project);
				lists.delete(project);
				clearTimeout(timers.get(project));
				timers.delete(project);
			}
		},
	};
};

export type ViewsController = ReturnType<typeof createViews>;
