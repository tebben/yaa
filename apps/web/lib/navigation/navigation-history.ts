// In-memory jump history across sections (with the page a plugin's shows),
// project overviews, worktrees (with their shown view) and settings pages
// (docs/spec/01-ui-layout-theming.md).
export const MAX_HISTORY = 100;

export type NavigationLocation =
	| { kind: "overview"; project: string }
	| { kind: "worktree"; project: string; worktree: string; view?: string }
	| { kind: "settings"; page: string }
	// `path` names the page a plugin's section shows, as its links do.
	| { kind: "section"; section: string; path?: string };

export type NavigationHistory = {
	readonly entries: readonly NavigationLocation[];
	readonly index: number;
};

export const EMPTY_HISTORY: NavigationHistory = { entries: [], index: -1 };

export const sameLocation = (
	a: NavigationLocation,
	b: NavigationLocation,
): boolean => {
	if (a.kind !== b.kind) return false;
	switch (a.kind) {
		case "overview":
			return b.kind === "overview" && a.project === b.project;
		case "worktree":
			return (
				b.kind === "worktree" &&
				a.project === b.project &&
				a.worktree === b.worktree &&
				a.view === b.view
			);
		case "settings":
			return b.kind === "settings" && a.page === b.page;
		case "section":
			return (
				b.kind === "section" && a.section === b.section && a.path === b.path
			);
	}
};

// The detail a place learns after it shows: a worktree's view, which loads
// with it, or the page a section names once it has mounted.
const detailOf = (location: NavigationLocation): string | undefined => {
	switch (location.kind) {
		case "worktree":
			return location.view;
		case "section":
			return location.path;
		case "overview":
		case "settings":
			return undefined;
	}
};

// Whether two locations are the same place, whatever detail each has.
const samePlace = (a: NavigationLocation, b: NavigationLocation): boolean => {
	if (a.kind === "worktree") {
		return (
			b.kind === "worktree" &&
			a.project === b.project &&
			a.worktree === b.worktree
		);
	}
	if (a.kind === "section") {
		return b.kind === "section" && a.section === b.section;
	}
	return sameLocation(a, b);
};

// Appends a newly visited location, truncating any forward branch and capping
// at `limit`. When a place learns its detail after it shows (a worktree's
// view, a section's page), the current entry is refined in place rather than
// duplicated, and a place shown again before it says its detail keeps the
// entry's. With `replace`, a new detail of the current place takes its entry
// too, as a section's list selection does.
export const recordLocation = (
	history: NavigationHistory,
	location: NavigationLocation,
	{ replace = false, limit = MAX_HISTORY } = {},
): NavigationHistory => {
	if (limit <= 0) return EMPTY_HISTORY;
	const current = history.entries[history.index];
	if (current !== undefined) {
		if (sameLocation(current, location)) return history;
		if (samePlace(current, location)) {
			const had = detailOf(current);
			const has = detailOf(location);
			if (had !== undefined && has === undefined) return history;
			if (had === undefined || replace) {
				return {
					entries: history.entries.with(history.index, location),
					index: history.index,
				};
			}
		}
	}
	const prefix =
		history.index < 0 ? [] : history.entries.slice(0, history.index + 1);
	const combined = [...prefix, location];
	const entries =
		combined.length > limit
			? combined.slice(combined.length - limit)
			: combined;
	return { entries, index: entries.length - 1 };
};

// Steps backward (-1) or forward (1), skipping entries that no longer resolve
// or resolve to `current`, and updating entries whose fallback view changed.
export const stepHistory = (
	history: NavigationHistory,
	direction: -1 | 1,
	resolve: (entry: NavigationLocation) => NavigationLocation | undefined,
	current?: NavigationLocation,
): { history: NavigationHistory; target: NavigationLocation } | undefined => {
	for (
		let cursor = history.index + direction;
		cursor >= 0 && cursor < history.entries.length;
		cursor += direction
	) {
		const entry = history.entries[cursor];
		if (entry === undefined) continue;
		const target = resolve(entry);
		if (target === undefined) continue;
		if (current !== undefined && sameLocation(target, current)) continue;
		return {
			history: {
				entries: sameLocation(entry, target)
					? history.entries
					: history.entries.with(cursor, target),
				index: cursor,
			},
			target,
		};
	}
	return undefined;
};
