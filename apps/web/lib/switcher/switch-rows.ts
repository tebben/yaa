import { fuzzyFind } from "@yaa/commands/fuzzy-match";
import type { Project, Worktree } from "@yaa/contracts/projects";
import {
	type StateDetail,
	type WorktreeState,
	worktreeState,
} from "@yaa/contracts/worktree-state";

// What the switchers read about the worktrees (docs/spec/02-worktrees.md).
export type SwitchSource = {
	projects: readonly Project[];
	// Those of worktrees that are not idle.
	states: Partial<Record<string, WorktreeState>>;
	details: Partial<Record<string, StateDetail>>;
	// When the user last opened each worktree.
	visits: Partial<Record<string, number>>;
};

// Waiting on you: the worktree is blocked on you, failed, has a reply you
// have not read, or is ready to finish.
export const waitingStates: readonly WorktreeState[] = [
	"attention",
	"error",
	"unread",
	"done",
];

export const isWaiting = (state: WorktreeState) =>
	waitingStates.includes(state);

// What waits on you among the worktrees, and the most urgent state of those,
// for the rail, the footer and a folded project.
export const waiting = (
	worktrees: readonly Pick<Worktree, "id" | "settled">[],
	states: SwitchSource["states"],
	// The worktree you are in, which does not count.
	current: string | undefined,
): { count: number; state?: WorktreeState } => {
	const found = worktrees.flatMap(({ id, settled }) => {
		const state = states[id];
		return !settled && id !== current && state !== undefined && isWaiting(state)
			? [state]
			: [];
	});
	const [state] = worktreeState.options.filter((one) => found.includes(one));
	return { count: found.length, ...(state && { state }) };
};

export type SwitchGroup = "waiting" | "running" | "recent";

// One row of a switcher: a worktree, or a project's overview.
export type SwitchRow = {
	id: string;
	project: Project;
	worktree?: Worktree;
	// A project's row: how many of its worktrees are in use.
	worktrees?: number;
	state: WorktreeState;
	group: SwitchGroup;
	// What the age counts from: when it began to wait or run, or the last visit.
	since?: number;
	reason?: string;
};

const groupOf = (state: WorktreeState): SwitchGroup => {
	if (isWaiting(state)) return "waiting";
	return state === "running" ? "running" : "recent";
};

const groupOrder: readonly SwitchGroup[] = ["waiting", "running", "recent"];

// Waiting by state, most urgent first, then the longest waiting; running the
// longest running first; recent the last visited first, those never visited
// last. Ties keep the left menu's order.
const byGroup = (a: SwitchRow, b: SwitchRow) =>
	groupOrder.indexOf(a.group) - groupOrder.indexOf(b.group) ||
	(a.group === "waiting"
		? worktreeState.options.indexOf(a.state) -
			worktreeState.options.indexOf(b.state)
		: 0) ||
	(a.group === "recent"
		? (b.since ?? 0) - (a.since ?? 0)
		: (a.since ?? 0) - (b.since ?? 0));

const sinceOf = (
	group: SwitchGroup,
	id: string,
	{ details, visits }: SwitchSource,
) => (group === "recent" ? visits[id] : details[id]?.since);

// Every worktree in use, in all projects, but the one you are in, in the
// switcher's order.
export const worktreeRows = (
	source: SwitchSource,
	current: string | undefined,
): SwitchRow[] =>
	source.projects
		.flatMap((project) =>
			project.worktrees.flatMap((worktree): SwitchRow[] => {
				if (worktree.settled || worktree.id === current) return [];
				const state = source.states[worktree.id] ?? "idle";
				const group = groupOf(state);
				const since = sinceOf(group, worktree.id, source);
				const reason = source.details[worktree.id]?.reason?.text;
				return [
					{
						id: worktree.id,
						project,
						worktree,
						state,
						group,
						...(since !== undefined && { since }),
						...(reason !== undefined && state !== "idle" && { reason }),
					},
				];
			}),
		)
		.sort(byGroup);

const plural = (count: number, word: string) => `${count} ${word}`;

// Every project but the one whose overview you are on, in the same order:
// each as its most urgent waiting worktree, then running, then by your last
// visit to any of its worktrees.
export const projectRows = (
	source: SwitchSource,
	current: string | undefined,
): SwitchRow[] =>
	source.projects
		.flatMap((project): SwitchRow[] => {
			if (project.id === current) return [];
			const rows = worktreeRows({ ...source, projects: [project] }, undefined);
			const [first] = rows;
			const counts = groupOrder.flatMap((group) => {
				const count = rows.filter((row) => row.group === group).length;
				return group === "recent" || count === 0 ? [] : [plural(count, group)];
			});
			const group = first?.group ?? "recent";
			const since =
				group === "recent"
					? Math.max(0, ...rows.map((row) => row.since ?? 0)) || undefined
					: first?.since;
			return [
				{
					id: project.id,
					project,
					state: group === "recent" ? "idle" : (first?.state ?? "idle"),
					group,
					worktrees: project.worktrees.filter(({ settled }) => !settled).length,
					...(since !== undefined && { since }),
					...(counts.length > 0 && { reason: counts.join(", ") }),
				},
			];
		})
		.sort(byGroup);

// A row that matches the filter, with the positions of the characters that
// matched in its project's name and its branch.
export type MatchedRow = {
	row: SwitchRow;
	project: readonly number[];
	branch: readonly number[];
};

// The rows whose project and branch match what was typed, best first; ties
// keep the switcher's order.
export const filterRows = (
	query: string,
	rows: readonly SwitchRow[],
): MatchedRow[] =>
	rows
		.flatMap((row) => {
			const name = row.project.name;
			const found = fuzzyFind(query, `${name} ${row.worktree?.branch ?? ""}`);
			if (found === undefined) return [];
			const offset = name.length + 1;
			return [
				{
					score: found.score,
					matched: {
						row,
						project: found.positions.filter((at) => at < name.length),
						branch: found.positions
							.filter((at) => at >= offset)
							.map((at) => at - offset),
					},
				},
			];
		})
		.sort((a, b) => b.score - a.score)
		.map(({ matched }) => matched);
