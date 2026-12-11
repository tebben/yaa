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

// Waiting on you: the worktree is blocked on you, failed, or has a reply you
// have not read. Ready to finish is shown but does not ask you to act.
export const waitingStates: readonly WorktreeState[] = [
	"attention",
	"error",
	"unread",
];

export const isWaiting = (state: WorktreeState) =>
	waitingStates.includes(state);

// What waits on you among the worktrees, and the most urgent state of those,
// for the rail, the footer and a folded project.
export const waiting = (
	worktrees: readonly Pick<Worktree, "id" | "archived">[],
	states: SwitchSource["states"],
	// The worktree you are in, which does not count.
	current: string | undefined,
): { count: number; state?: WorktreeState } => {
	const found = worktrees.flatMap(({ id, archived }) => {
		const state = states[id];
		return !archived &&
			id !== current &&
			state !== undefined &&
			isWaiting(state)
			? [state]
			: [];
	});
	const [state] = worktreeState.options.filter((one) => found.includes(one));
	return { count: found.length, ...(state && { state }) };
};

// How many rows a number key opens: 1 to 9, then 0 for the tenth.
export const NUMBERED = 10;

// The single-digit key cap for a row index, or undefined from row 11 on.
export const rowKey = (index: number): string | undefined => {
	if (index >= 0 && index < 9) return String(index + 1);
	return index === 9 ? "0" : undefined;
};

// "active" is the active worktree or project, pinned first.
export type SwitchGroup = "active" | "waiting" | "running" | "recent";

// One row of a switcher: a worktree, or a project's overview.
export type SwitchRow = {
	id: string;
	project: Project;
	worktree?: Worktree;
	// A project's row: how many of its worktrees wait and run, or how many
	// are in use when none does, in the branch's column.
	summary?: string;
	state: WorktreeState;
	group: SwitchGroup;
	// What the age counts from: when it began to wait or run, or the last visit.
	since?: number;
	// Why it waits or what it runs; for a quiet worktree its issue.
	reason?: string;
};

// Worktree states the user can clear from the switcher without opening the
// worktree. Live permission/question requests are not dismissible.
export const canDismissRow = (row: SwitchRow): boolean =>
	row.worktree !== undefined &&
	(row.state === "error" || row.state === "unread");

// Which row starts focused: the second row when already viewing the pinned
// first row (so Enter still jumps to the top waiting or recent item), and
// the first row when coming from another view or filtering.
export const initialSelection = (
	rows: readonly Pick<SwitchRow, "group">[],
	filtering: boolean,
	here: boolean,
): number => {
	if (filtering || rows.length <= 1) return 0;
	return here && rows[0]?.group === "active" ? 1 : 0;
};

const groupOf = (state: WorktreeState): SwitchGroup => {
	if (isWaiting(state)) return "waiting";
	return state === "running" ? "running" : "recent";
};

const groupOrder: readonly SwitchGroup[] = [
	"active",
	"waiting",
	"running",
	"recent",
];

// Active first; waiting by state, most urgent first, then the longest
// waiting; running the longest running first; recent the last visited first,
// those never visited last. Ties keep the left menu's order.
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

const reasonOf = (
	worktree: Worktree,
	state: WorktreeState,
	{ details }: SwitchSource,
) => {
	if (state !== "idle") return details[worktree.id]?.reason?.text;
	const { issue } = worktree;
	return issue && `${issue.key} ${issue.title}`;
};

// Every worktree in use, in all projects, in the switcher's order, with the
// active one pinned first.
export const worktreeRows = (
	source: SwitchSource,
	active: string | undefined,
): SwitchRow[] =>
	source.projects
		.flatMap((project) =>
			project.worktrees.flatMap((worktree): SwitchRow[] => {
				if (worktree.archived) return [];
				const state = source.states[worktree.id] ?? "idle";
				const natural = groupOf(state);
				const group = worktree.id === active ? "active" : natural;
				const since = sinceOf(natural, worktree.id, source);
				const reason = reasonOf(worktree, state, source);
				return [
					{
						id: worktree.id,
						project,
						worktree,
						state,
						group,
						...(since !== undefined && { since }),
						...(reason !== undefined && { reason }),
					},
				];
			}),
		)
		.sort(byGroup);

// Every project, in the same order, with the active one pinned first: each as
// its most urgent worktree, why it waits or what it runs, and how many of
// its worktrees wait and run; then by your last visit to any of them.
export const projectRows = (
	source: SwitchSource,
	active: string | undefined,
): SwitchRow[] =>
	source.projects
		.map((project): SwitchRow => {
			const rows = worktreeRows({ ...source, projects: [project] }, undefined);
			const [first] = rows;
			const busy = first !== undefined && first.group !== "recent";
			const counts = (["waiting", "running"] as const).flatMap((group) => {
				const count = rows.filter((row) => row.group === group).length;
				return count === 0 ? [] : [`${count} ${group}`];
			});
			const summary =
				counts.length > 0
					? counts.join(", ")
					: `${rows.length} ${rows.length === 1 ? "worktree" : "worktrees"}`;
			const since = busy
				? first.since
				: Math.max(0, ...rows.map((row) => row.since ?? 0)) || undefined;
			const reason =
				busy &&
				first.worktree &&
				[first.worktree.branch, first.reason].filter(Boolean).join(": ");
			return {
				id: project.id,
				project,
				state: busy ? first.state : "idle",
				group: project.id === active ? "active" : busy ? first.group : "recent",
				summary,
				...(since !== undefined && { since }),
				...(reason && { reason }),
			};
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
