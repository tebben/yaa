import type { Project } from "@yaa/contracts/projects";
import type { ProjectViews, View } from "@yaa/contracts/views";
import { createDock, type DockController, type PanelKind } from "@yaa/ui/dock";
import { SvelteMap } from "svelte/reactivity";
import type { CoreClient } from "../core-connection.ts";
import { migratePanelLayout } from "./panel-layout.ts";
import {
	activeView,
	firstViews,
	firstViewWith,
	kindsInViews,
	type Preset,
	placementsOf,
	withLayout,
	withPreset,
} from "./view-list.ts";

// Dragging a sash changes the layout on every frame; save once it settles.
const SAVE_DELAY_MS = 500;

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
	let available = $state.raw<ReadonlyMap<string, PanelKind>>(new Map());
	kinds.then((all) => {
		available = all;
	}, fail);
	const timers = new Map<string, ReturnType<typeof setTimeout>>();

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
			placements: placementsOf(view),
		});
	};

	// Lets the worktree's panels that no view has any more go.
	const release = (worktree: string) => {
		const list = listOf(worktree);
		if (list) docks.get(worktree)?.prune(kindsInViews(list.views));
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
			change(worktree, withPreset(list.views, view.id, preset));
			sync(worktree);
			release(worktree);
		},
		// Created docks by worktree id.
		get docks(): ReadonlyMap<string, DockController> {
			return docks;
		},
		// Loads the project's views and makes the worktree's dock, once.
		open(worktree: string, project: string) {
			if (projects.has(worktree)) return;
			projects.set(worktree, project);
			Promise.all([load(project), kinds]).then(
				([, all]) => {
					if (!projects.has(worktree)) return;
					docks.set(
						worktree,
						createDock({
							kinds: all,
							onChange: (view, layout) => {
								const list = listOf(worktree);
								if (list)
									change(worktree, withLayout(list.views, view, layout));
							},
							onClosed: () => release(worktree),
							onSplit,
						}),
					);
				},
				(reason: unknown) => {
					projects.delete(worktree);
					fail(reason);
				},
			);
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
		// Gives the view on screen its preset's layout again, or empties it.
		reset(worktree: string) {
			const list = listOf(worktree);
			const view = current(worktree);
			if (list === undefined || view === undefined) return;
			change(worktree, withLayout(list.views, view.id, null));
			sync(worktree);
			release(worktree);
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
