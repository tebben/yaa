import type { Place } from "@yaa/contracts/projects";
import { age } from "@yaa/ui";
import { tick } from "svelte";
import type { Attachment } from "svelte/attachments";
import type { ProjectsController } from "../projects/index.ts";
import {
	filterRows,
	type MatchedRow,
	projectRows,
	type SwitchRow,
	worktreeRows,
} from "./switch-rows.ts";

// Which switcher is open: the worktrees, or the projects' overviews.
export type SwitchMode = "worktree" | "project";

type SwitcherOptions = {
	projects: Pick<
		ProjectsController,
		| "projects"
		| "states"
		| "details"
		| "visits"
		| "worktree"
		| "view"
		| "selected"
	>;
	// Opens the row's place, as selecting it in the left menu does.
	go(place: Place): void;
};

// How many rows a number key opens.
export const NUMBERED = 9;

// How often the ages move on while the switcher is open.
const TICK_MS = 30_000;

const unmatched = (row: SwitchRow): MatchedRow => ({
	row,
	project: [],
	branch: [],
});

// The worktree switcher and the project switcher: one overlay that lists
// what waits on you first, opened with a key, with a filter shown by `/`
// (docs/spec/02-worktrees.md). It owns the keyboard while open.
export const createSwitcher = ({ projects, go }: SwitcherOptions) => {
	let mode = $state<SwitchMode>();
	let filtering = $state(false);
	let query = $state("");
	let selected = $state(0);
	let now = $state(Date.now());
	let ticking: ReturnType<typeof setInterval> | undefined;
	let returnFocus: HTMLElement | undefined;
	let frame: HTMLElement | undefined;

	const source = () => ({
		projects: projects.projects,
		states: projects.states,
		details: projects.details,
		visits: projects.visits,
	});
	const all = $derived.by(() => {
		if (mode === "project") {
			const here =
				projects.view === "overview" ? projects.selected?.id : undefined;
			return projectRows(source(), here);
		}
		return mode === "worktree"
			? worktreeRows(source(), projects.worktree?.id)
			: [];
	});
	const rows = $derived(
		filtering ? filterRows(query, all) : all.map(unmatched),
	);

	const hide = () => {
		if (mode === undefined) return;
		mode = undefined;
		filtering = false;
		query = "";
		clearInterval(ticking);
		ticking = undefined;
		returnFocus?.focus();
		returnFocus = undefined;
	};

	const openRow = (index: number) => {
		const row = rows[index]?.row;
		if (row === undefined) return;
		hide();
		go(
			row.worktree === undefined
				? { project: row.project.id }
				: { project: row.project.id, worktree: row.worktree.id },
		);
	};

	const move = (step: 1 | -1) => {
		const count = rows.length;
		if (count === 0) return;
		selected = (selected + step + count) % count;
	};

	return {
		get mode() {
			return mode;
		},
		get open() {
			return mode !== undefined;
		},
		get filtering() {
			return filtering;
		},
		get rows() {
			return rows;
		},
		get selected() {
			return selected;
		},
		get query() {
			return query;
		},
		set query(text: string) {
			query = text;
			selected = 0;
		},
		// Where you switch from, for the title.
		get from() {
			const project = projects.selected?.name;
			if (mode === "project" || projects.worktree === undefined) return project;
			return `${project ?? ""} / ${projects.worktree.branch}`;
		},
		show(next: SwitchMode) {
			if (mode === undefined) {
				const active = document.activeElement;
				returnFocus = active instanceof HTMLElement ? active : undefined;
			}
			mode = next;
			filtering = false;
			query = "";
			selected = 0;
			now = Date.now();
			ticking ??= setInterval(() => {
				now = Date.now();
			}, TICK_MS);
		},
		// How long the row has waited, run, or been left; "now" under a minute.
		ageOf(row: SwitchRow): string | undefined {
			return row.since === undefined
				? undefined
				: (age(row.since, now) ?? "now");
		},
		hide,
		// Escape: clears and hides the filter, then closes.
		back() {
			if (!filtering) {
				hide();
				return;
			}
			filtering = false;
			query = "";
			selected = 0;
			frame?.focus();
		},
		showFilter() {
			filtering = true;
			selected = 0;
		},
		openRow,
		runSelected: () => openRow(selected),
		select(index: number) {
			selected = index;
		},
		next: () => move(1),
		previous: () => move(-1),
		frame: ((node) => {
			frame = node;
			node.focus();
			return () => {
				frame = undefined;
			};
		}) satisfies Attachment<HTMLElement>,
		// The filter field takes focus as it shows.
		field: ((node) => {
			tick().then(() => node.focus());
		}) satisfies Attachment<HTMLInputElement>,
	};
};

export type SwitcherController = ReturnType<typeof createSwitcher>;
