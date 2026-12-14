import Folder from "@lucide/svelte/icons/folder";
import GitBranch from "@lucide/svelte/icons/git-branch";
import LayoutGrid from "@lucide/svelte/icons/layout-grid";
import Server from "@lucide/svelte/icons/server";
import { errorMessage } from "@yaa/contracts/errors";
import type { BranchStatus, Place, Project } from "@yaa/contracts/projects";
import type { Disposable } from "@yaa/contracts/protocol";
import {
	type RunLabel,
	type StateDetail,
	type WorktreeState,
	waiting,
} from "@yaa/contracts/worktree-state";
import type { ProjectSnapshot, SectionProjectsState } from "@yaa/plugin-api/ui";
import { age, createClock } from "@yaa/ui";
import { arrive, editField, focusableItems } from "@yaa/ui/focus";
import { tick } from "svelte";
import type { Attachment } from "svelte/attachments";
import type { CoreConnection } from "../core-connection.ts";
import type { Crumb } from "../shell/index.ts";
import {
	filterTree,
	listedPlace,
	nextWorktree,
	stepWorktree,
} from "./project-tree.ts";

type ProjectsOptions = {
	core: CoreConnection;
	// A failure, keyed by what failed when a later success clears it.
	report(message: string, key?: string): void;
	clear(key: string): void;
	// What failed without the user asking, such as reading the status again.
	log(message: string): void;
	// A worktree is about to show, so its dock can load.
	opening(worktree: string, project: string): void;
	// A project's overview is about to show, so its dock can load.
	openingOverview(project: string): void;
	// The projects there are now; docks of what is gone can go.
	listed(projects: readonly Project[]): void;
};

// The project list core keeps, with each project's worktrees and their
// states, where the grid is, and the search over the tree (docs/spec/02-worktrees.md).
export const createProjects = ({
	core: { client, onRestart },
	report,
	clear,
	log,
	opening,
	openingOverview,
	listed,
}: ProjectsOptions) => {
	let projects = $state.raw<readonly Project[]>([]);
	let loaded = $state(false);
	let place = $state.raw<Place>();
	// The worktrees that are not idle, and when and why their state began.
	let states = $state.raw<Partial<Record<string, WorktreeState>>>({});
	let details = $state.raw<Partial<Record<string, StateDetail>>>({});
	// The workflow run going on in each worktree that has one.
	let runs = $state.raw<Partial<Record<string, RunLabel>>>({});
	const clock = createClock();
	// When the user last opened each worktree.
	let visits = $state.raw<Partial<Record<string, number>>>({});
	// The status of the open worktree, once core answers.
	let status = $state.raw<{ id: string; value: BranchStatus }>();
	let query = $state("");
	// The search field shows from its command until it is cleared or left
	// empty.
	let searchOpened = $state(false);
	// The projects folded in the menu, as core keeps them.
	let collapsed = $state.raw<ReadonlySet<string>>(new Set());
	// The projects whose archived worktrees show; none at first.
	let archivedShown = $state.raw<ReadonlySet<string>>(new Set());

	// A removed project, or a deleted or archived worktree, is no longer
	// selected.
	const selected = $derived(
		projects.find((project) => project.id === place?.project),
	);
	const worktree = $derived(
		place?.worktree === undefined
			? undefined
			: selected?.worktrees.find(
					({ id, archived }) => id === place?.worktree && !archived,
				),
	);
	// Each listed worktree with its project, by the worktree's id.
	const byWorktree = $derived(
		new Map(
			projects.flatMap((project) =>
				project.worktrees.map((one) => [one.id, { project, worktree: one }]),
			),
		),
	);
	const tree = $derived(filterTree(query, projects));
	// What waits on you in every project, but the worktree you are in.
	const waitingAll = $derived(
		waiting(
			projects.flatMap(({ worktrees }) => worktrees),
			states,
			worktree?.id,
		),
	);

	// The search field and the tree, for the keys that move between them.
	let searchField: HTMLInputElement | undefined;
	let treeList: HTMLElement | undefined;

	const fail = (reason: unknown) => report(`Projects: ${errorMessage(reason)}`);
	const listeners = new Set<(state: SectionProjectsState) => void>();
	const projectListeners = new Map<
		string,
		Set<(snapshot: ProjectSnapshot) => void>
	>();
	const snapshot = (): SectionProjectsState => ({
		projects,
		selectedProjectId: selected?.id,
		selectedWorktreeId: worktree?.id,
	});
	const notifyWatchers = () => {
		if (listeners.size === 0) return;
		const state = snapshot();
		for (const listener of listeners) listener(state);
	};
	const projectSnapshot = (project: Project): ProjectSnapshot => ({
		project,
		states: Object.fromEntries(
			project.worktrees.flatMap(({ id }) => {
				const state = states[id];
				return state === undefined ? [] : [[id, state] as const];
			}),
		),
	});
	const notifyProjectWatchers = () => {
		if (projectListeners.size === 0) return;
		for (const [projectId, subscribers] of projectListeners) {
			const found = projects.find(({ id }) => id === projectId);
			if (found === undefined) continue;
			const next = projectSnapshot(found);
			for (const listener of subscribers) listener(next);
		}
	};

	const go = (next: Place) => {
		place = next;
		notifyWatchers();
		client.request("place.save", next).catch(fail);
		const id = next.worktree;
		if (id === undefined) {
			openingOverview(next.project);
			return;
		}
		visits = { ...visits, [id]: Date.now() };
		opening(id, next.project);
		readStatus(id);
	};

	const readStatus = (id: string) => {
		client.request("worktrees.status", { id }).then(
			(value) => {
				if (place?.worktree === id) status = { id, value };
			},
			(reason: unknown) => {
				// The footer shows no status rather than an old one.
				if (status?.id === id) status = undefined;
				log(
					`Reading the status of worktree ${id} failed: ${errorMessage(reason)}`,
				);
			},
		);
	};
	// Sent while a view watches the worktree, as the git panel does.
	client.subscribe("files.changed", ({ worktree }) => {
		if (worktree === place?.worktree) readStatus(worktree);
	});
	client.subscribe("git.task", ({ worktree, task }) => {
		if (task === null && worktree === place?.worktree) readStatus(worktree);
	});

	const update = (next: readonly Project[]) => {
		projects = next;
		listed(next);
		notifyWatchers();
		notifyProjectWatchers();
	};

	const stateOf = (worktree: string): WorktreeState =>
		states[worktree] ?? "idle";
	client.subscribe("worktrees.statesChanged", (changed) => {
		states = changed.states;
		details = changed.details;
		runs = changed.runs;
		notifyProjectWatchers();
	});
	client.subscribe("projects.changed", (changed) => update(changed.projects));

	// What core holds, read at start and again from a restarted core, whose
	// changes while it was down sent no events.
	const read = () => {
		client.request("worktrees.states", {}).then((current) => {
			states = current.states;
			details = current.details;
			runs = current.runs;
			notifyProjectWatchers();
		}, fail);
		client.request("menu.getFolded", {}).then((saved) => {
			collapsed = new Set(saved.projects);
		}, fail);
		client.request("place.visits", {}).then((saved) => {
			visits = { ...saved.visits, ...visits };
		}, fail);
		// The window opens where it was, while that is still listed; otherwise
		// on the first project's main checkout.
		Promise.all([
			client.request("projects.list", {}),
			client.request("place.get", {}),
		]).then(([list, saved]) => {
			update(list.projects);
			if (place === undefined) {
				const start = saved.place && listedPlace(list.projects, saved.place);
				const [first] = list.projects;
				const main = first?.worktrees[0];
				if (start) go(start);
				else if (first && main) go({ project: first.id, worktree: main.id });
			}
			loaded = true;
		}, fail);
		if (place?.worktree !== undefined) readStatus(place.worktree);
	};
	read();
	onRestart(read);

	return {
		get loaded() {
			return loaded;
		},
		get projects() {
			return projects;
		},
		project: (id: string) => projects.find((project) => project.id === id),
		// A listed worktree with its project, archived or not.
		locate: (worktree: string) => byWorktree.get(worktree),
		get tree() {
			return tree;
		},
		get selected() {
			return selected;
		},
		// The worktree the grid shows; undefined on an overview.
		get worktree() {
			return worktree;
		},
		get place(): Place | undefined {
			return selected && place;
		},
		get view(): "overview" | "worktree" | undefined {
			if (selected === undefined) return undefined;
			if (place?.worktree === undefined) return "overview";
			return worktree && "worktree";
		},
		// The header's path: the project, then its overview or its branch.
		get crumbs(): Crumb[] {
			if (selected === undefined) return [];
			const project: Crumb = {
				icon: selected.ssh === undefined ? Folder : Server,
				label: selected.name,
			};
			if (place?.worktree === undefined) {
				return [project, { icon: LayoutGrid, label: "Overview" }];
			}
			return worktree === undefined
				? [project]
				: [project, { icon: GitBranch, label: worktree.branch, mono: true }];
		},
		get status(): BranchStatus | undefined {
			return status !== undefined && status.id === worktree?.id
				? status.value
				: undefined;
		},
		get query() {
			return query;
		},
		set query(text: string) {
			query = text;
		},
		// While searching, every project shows what matched.
		isExpanded(id: string) {
			return query.trim() !== "" || !collapsed.has(id);
		},
		// While searching, folding would change nothing on screen, so the
		// stored fold stays as it is.
		toggle(id: string) {
			if (query.trim() !== "") return;
			const next = new Set(collapsed);
			const folded = !next.delete(id);
			if (folded) next.add(id);
			collapsed = next;
			client.request("menu.saveFolded", { project: id, folded }).catch(fail);
		},
		// While searching, the archived worktrees that matched show too.
		isArchivedShown(id: string) {
			return query.trim() !== "" || archivedShown.has(id);
		},
		toggleArchived(id: string) {
			const next = new Set(archivedShown);
			if (!next.delete(id)) next.add(id);
			archivedShown = next;
		},
		go,
		stateOf,
		get states() {
			return states;
		},
		get details() {
			return details;
		},
		// The stage of the workflow run going on in a worktree, if one is.
		runOf(worktree: string): RunLabel | undefined {
			return runs[worktree];
		},
		// How long a worktree that is not idle has been in its state, such as
		// "4m"; undefined while idle or under a minute.
		ageOf(worktree: string): string | undefined {
			const since = details[worktree]?.since;
			return since === undefined ? undefined : age(since, clock.now);
		},
		get visits() {
			return visits;
		},
		// What waits on you, in one project or in all of them, but the
		// worktree you are in (docs/spec/02-worktrees.md).
		waiting(project?: Project) {
			return project === undefined
				? waitingAll
				: waiting(project.worktrees, states, worktree?.id);
		},
		// To the next worktree in the tree that needs attention or has an
		// unread reply, if one does.
		nextAttention() {
			const next = nextWorktree(projects, place, (id) => {
				const state = stateOf(id);
				return state === "attention" || state === "unread";
			});
			if (next !== undefined) go(next);
		},
		// The next or previous worktree in the tree, across projects.
		step(by: 1 | -1) {
			const next = stepWorktree(projects, place, by);
			if (next !== undefined) go(next);
		},
		searchField: ((element: HTMLInputElement) => {
			searchField = element;
			return () => {
				searchField = undefined;
			};
		}) satisfies Attachment<HTMLInputElement>,
		treeList: ((element: HTMLElement) => {
			treeList = element;
			return () => {
				treeList = undefined;
			};
		}) satisfies Attachment<HTMLElement>,
		get searchShown() {
			return searchOpened;
		},
		async focusSearch() {
			searchOpened = true;
			await tick();
			if (searchField === undefined) return;
			editField(searchField, { focusVisible: true });
			searchField.select();
		},
		// Clears the search and hides its field.
		closeSearch() {
			query = "";
			searchOpened = false;
		},
		// Focus left the search field: an empty one goes.
		searchLeft() {
			if (query.trim() === "") searchOpened = false;
		},
		// The first row of the tree, or the search field when the tree is empty.
		focusTree() {
			const [first] = treeList === undefined ? [] : focusableItems(treeList);
			const to = first ?? searchField;
			if (to !== undefined) arrive(to, { focusVisible: true });
		},
		remove(id: string) {
			client.request("projects.remove", { id }).catch(fail);
		},
		// Asks for a folder with the system's picker and adds its repository,
		// selecting the overview, or the worktree the folder is in when it is
		// not the main checkout; the footer says why one cannot be added.
		add() {
			client
				.request("dialog.pickFolder", { repository: true })
				.then(({ path }) =>
					path === null ? undefined : client.request("projects.add", { path }),
				)
				.then(
					(result) => {
						if (result === undefined) return;
						if ("problem" in result) {
							report(result.problem, "project.add");
							return;
						}
						clear("project.add");
						go({
							project: result.project.id,
							...(result.worktree === undefined
								? {}
								: { worktree: result.worktree.id }),
						});
					},
					(reason: unknown) =>
						report(`Projects: ${errorMessage(reason)}`, "project.add"),
				);
		},
		watch(listener: (state: SectionProjectsState) => void): Disposable {
			listeners.add(listener);
			listener(snapshot());
			return {
				dispose() {
					listeners.delete(listener);
				},
			};
		},
		watchProject(
			projectId: string,
			listener: (snapshot: ProjectSnapshot) => void,
		): Disposable {
			const subscribers = projectListeners.get(projectId) ?? new Set();
			projectListeners.set(projectId, subscribers);
			subscribers.add(listener);
			const found = projects.find(({ id }) => id === projectId);
			if (found !== undefined) listener(projectSnapshot(found));
			return {
				dispose() {
					subscribers.delete(listener);
					if (subscribers.size === 0) projectListeners.delete(projectId);
				},
			};
		},
	};
};

export type ProjectsController = ReturnType<typeof createProjects>;
