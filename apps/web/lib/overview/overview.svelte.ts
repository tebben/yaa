import type { Project } from "@yaa/contracts/projects";
import { createDock, type DockController, type PanelKind } from "@yaa/ui/dock";
import { SvelteMap } from "svelte/reactivity";
import type { CoreClient } from "../core-connection.ts";
import { defaultOverviewColumns } from "./overview-layout.ts";

// The single grid id of a project's overview dock.
const VIEW_ID = "overview";
// Dragging a sash changes the layout on every frame; save once it settles.
const SAVE_DELAY_MS = 500;

type OverviewOptions = {
	client: CoreClient;
	// Every project-scoped panel kind, once plugins have answered.
	kinds: Promise<ReadonlyMap<string, PanelKind>>;
	fail(reason: unknown): void;
	// The user asked for a panel beside the focused one of the grid on screen.
	onSplit(): void;
};

// One dock grid per opened project overview, keeping panel state across
// switches and saving each project's layout in SQLite
// (docs/spec/02-worktrees.md).
export const createOverview = ({
	client,
	kinds,
	fail,
	onSplit,
}: OverviewOptions) => {
	// Saved layouts by project: null means the default columns.
	const layouts = new SvelteMap<string, string | null>();
	const docks = new SvelteMap<string, DockController>();
	const opened = new Set<string>();
	const loading = new Map<string, Promise<void>>();
	const timers = new Map<string, ReturnType<typeof setTimeout>>();
	let available = $state.raw<ReadonlyMap<string, PanelKind>>(new Map());
	kinds.then((all) => {
		available = all;
	}, fail);

	const load = (project: string) => {
		let request = loading.get(project);
		if (request === undefined) {
			request = client.request("overview.get", { project }).then(
				({ layout }) => {
					layouts.set(project, layout);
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

	const save = (project: string, layout: string) => {
		if (!opened.has(project)) return;
		layouts.set(project, layout);
		clearTimeout(timers.get(project));
		timers.set(
			project,
			setTimeout(() => {
				timers.delete(project);
				const current = layouts.get(project);
				if (current === undefined) return;
				client
					.request("overview.save", { project, layout: current })
					.catch(fail);
			}, SAVE_DELAY_MS),
		);
	};

	// Shows the project's overview layout in its dock, which must be on screen.
	const sync = (project: string) => {
		if (!layouts.has(project)) return;
		const layout = layouts.get(project) ?? null;
		docks.get(project)?.load({
			id: VIEW_ID,
			source: layout,
			layout: layout ?? undefined,
			columns: defaultOverviewColumns,
		});
	};

	return {
		get kinds() {
			return available;
		},
		setKinds(next: ReadonlyMap<string, PanelKind>) {
			available = next;
			for (const dock of docks.values()) dock.setKinds(next);
		},
		get docks(): ReadonlyMap<string, DockController> {
			return docks;
		},
		open(project: string) {
			if (opened.has(project)) return;
			opened.add(project);
			void Promise.all([load(project), kinds]).then(
				([, all]) => {
					if (!opened.has(project)) return;
					docks.set(
						project,
						createDock({
							kinds: available.size > 0 ? available : all,
							onChange: (_view, layout) => save(project, layout),
							onClosed: (kind) => docks.get(project)?.release([kind]),
							onSplit,
						}),
					);
				},
				(reason: unknown) => {
					opened.delete(project);
					fail(reason);
				},
			);
		},
		sync,
		goTo(project: string, kind: string) {
			docks.get(project)?.goTo(kind);
		},
		reset(project: string) {
			if (!opened.has(project)) return;
			clearTimeout(timers.get(project));
			timers.delete(project);
			layouts.set(project, null);
			client.request("overview.save", { project, layout: null }).catch(fail);
			sync(project);
			docks.get(project)?.release(available.keys());
		},
		keep(listed: readonly Project[]) {
			const known = new Set(listed.map(({ id }) => id));
			for (const id of [...opened]) {
				if (known.has(id)) continue;
				opened.delete(id);
				docks.delete(id);
				loading.delete(id);
				layouts.delete(id);
				clearTimeout(timers.get(id));
				timers.delete(id);
			}
		},
	};
};

export type OverviewController = ReturnType<typeof createOverview>;
