import type { Place } from "@yaa/contracts/projects";
import { age } from "@yaa/ui";
import { tick } from "svelte";
import type { Attachment } from "svelte/attachments";
import { createClock } from "../clock.svelte.ts";
import type { ProjectsController } from "../projects/index.ts";
import {
	canDismissRow,
	filterRows,
	initialSelection,
	type MatchedRow,
	NUMBERED,
	projectRows,
	rowKey,
	type SwitchRow,
	waiting,
	worktreeRows,
} from "./switch-rows.ts";

// Which switcher is open: the worktrees, or the projects' overviews.
export type SwitchMode = "worktree" | "project";

export type PinTag = "here" | "active";

type SwitcherOptions = {
	projects: Pick<
		ProjectsController,
		| "projects"
		| "states"
		| "details"
		| "visits"
		| "worktree"
		| "selected"
		| "view"
	>;
	// The active rail section, so the switcher knows whether the user is
	// literally on the active worktree or overview, or in another section.
	section(): { id: string; title: string };
	// Opens the row's place, as selecting it in the left menu does.
	go(place: Place): void;
	clearError(worktree: string): void;
	markRead(worktree: string): void;
	// Moves focus into the grid on screen.
	enterDock(): void;
};

export { NUMBERED, rowKey };

const unmatched = (row: SwitchRow): MatchedRow => ({
	row,
	project: [],
	branch: [],
});

// The worktree switcher and the project overview switcher: one overlay that
// pins the active item on top and lists what waits on you next, with a filter
// shown by `/` (docs/spec/02-worktrees.md). It owns the keyboard while open.
export const createSwitcher = ({
	projects,
	section,
	go,
	clearError,
	markRead,
	enterDock,
}: SwitcherOptions) => {
	let mode = $state<SwitchMode>();
	let filtering = $state(false);
	let query = $state("");
	let selected = $state(0);
	const clock = createClock();
	let returnFocus: HTMLElement | undefined;
	let frame: HTMLElement | undefined;

	const source = () => ({
		projects: projects.projects,
		states: projects.states,
		details: projects.details,
		visits: projects.visits,
	});
	// Whether the user is literally viewing the active row right now.
	const isHere = $derived.by(() => {
		if (section().id !== "projects") return false;
		if (mode === "project") {
			return projects.view === "overview" && projects.selected !== undefined;
		}
		return (
			mode === "worktree" &&
			projects.view === "worktree" &&
			projects.worktree !== undefined
		);
	});
	const all = $derived.by(() => {
		if (mode === "project") return projectRows(source(), projects.selected?.id);
		return mode === "worktree"
			? worktreeRows(source(), projects.worktree?.id)
			: [];
	});
	const rows = $derived(
		filtering ? filterRows(query, all) : all.map(unmatched),
	);
	const clampedSelected = $derived(
		rows.length === 0 ? 0 : Math.min(selected, rows.length - 1),
	);
	const waitingSummary = $derived(
		waiting(
			projects.projects.flatMap(({ worktrees }) => worktrees),
			projects.states,
			section().id === "projects" && projects.view === "worktree"
				? projects.worktree?.id
				: undefined,
		),
	);
	const singleProject = $derived(projects.projects.length <= 1);
	const showDividerAfterFirst = $derived(
		!filtering && rows.length > 1 && rows[0]?.row.group === "active",
	);
	const canDismissSelected = $derived.by(() => {
		const row = rows[clampedSelected]?.row;
		return row !== undefined && canDismissRow(row);
	});

	const defaultSelected = () =>
		initialSelection(
			rows.map(({ row }) => row),
			filtering,
			isHere,
		);

	// Closes the overlay; gives what had focus before it.
	const close = () => {
		const back = returnFocus;
		mode = undefined;
		filtering = false;
		query = "";
		returnFocus = undefined;
		return back;
	};
	const hide = () => {
		if (mode === undefined) return;
		close()?.focus();
	};

	const setMode = (next: SwitchMode) => {
		const wasFiltering = filtering;
		mode = next;
		filtering = false;
		query = "";
		selected = defaultSelected();
		if (wasFiltering) frame?.focus();
	};

	const openRow = (index: number) => {
		const row = rows[index]?.row;
		if (row === undefined) return;
		close();
		go(
			row.worktree === undefined
				? { project: row.project.id }
				: { project: row.project.id, worktree: row.worktree.id },
		);
		// Into the grid it shows, once that is on screen: what had focus may be
		// in the grid just left, now hidden, or nowhere at all.
		void tick().then(enterDock);
	};

	const dismissRow = (index: number) => {
		const row = rows[index]?.row;
		if (row === undefined || !canDismissRow(row)) return;
		if (row.state === "error") clearError(row.id);
		else if (row.state === "unread") markRead(row.id);
	};

	const move = (step: 1 | -1) => {
		const count = rows.length;
		if (count === 0) return;
		selected = (clampedSelected + step + count) % count;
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
			return clampedSelected;
		},
		get query() {
			return query;
		},
		set query(text: string) {
			query = text;
			selected = 0;
		},
		get waiting() {
			return waitingSummary;
		},
		get singleProject() {
			return singleProject;
		},
		get showDividerAfterFirst() {
			return showDividerAfterFirst;
		},
		get canDismissSelected() {
			return canDismissSelected;
		},
		// Where you switch from, for the header.
		get from() {
			const activeSection = section();
			if (activeSection.id !== "projects") return activeSection.title;
			const project = projects.selected?.name;
			if (projects.view === "overview") {
				return project === undefined ? undefined : `${project} / Overview`;
			}
			if (projects.worktree === undefined) return project;
			return `${project ?? ""} / ${projects.worktree.branch}`;
		},
		show(next: SwitchMode) {
			if (mode === undefined) {
				const active = document.activeElement;
				returnFocus = active instanceof HTMLElement ? active : undefined;
			}
			setMode(next);
		},
		// Switches to `next`, or closes if already showing it.
		toggle(next: SwitchMode) {
			if (mode === next) {
				hide();
				return;
			}
			setMode(next);
		},
		setMode,
		toggleMode() {
			if (mode === undefined) return;
			setMode(mode === "worktree" ? "project" : "worktree");
		},
		pinTag(row: SwitchRow): PinTag | undefined {
			if (row.group !== "active") return undefined;
			return isHere ? "here" : "active";
		},
		// How long the row has waited, run, or been left; "now" under a minute.
		ageOf(row: SwitchRow): string | undefined {
			if (row.group === "active") return undefined;
			return row.since === undefined
				? undefined
				: (age(row.since, clock.now) ?? "now");
		},
		canDismiss: canDismissRow,
		dismissRow,
		dismissSelected: () => dismissRow(clampedSelected),
		hide,
		// Escape: clears and hides the filter, then closes.
		back() {
			if (!filtering) {
				hide();
				return;
			}
			filtering = false;
			query = "";
			selected = defaultSelected();
			frame?.focus();
		},
		showFilter() {
			filtering = true;
			selected = 0;
		},
		openRow,
		runSelected: () => openRow(clampedSelected),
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
