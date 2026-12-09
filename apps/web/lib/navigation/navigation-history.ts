// In-memory jump history across sections, project overviews, worktrees (with
// their shown view) and settings pages (docs/spec/01-ui-layout-theming.md).
export const MAX_HISTORY = 100;

export type NavigationLocation =
	| { kind: "overview"; project: string }
	| { kind: "worktree"; project: string; worktree: string; view?: string }
	| { kind: "settings"; page: string }
	| { kind: "section"; section: string };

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
			return b.kind === "section" && a.section === b.section;
	}
};

// Appends a newly visited location, truncating any forward branch and capping
// at `limit`. When a worktree's views load asynchronously after opening it, the
// current entry is refined in place rather than duplicated.
export const recordLocation = (
	history: NavigationHistory,
	location: NavigationLocation,
	limit = MAX_HISTORY,
): NavigationHistory => {
	if (limit <= 0) return EMPTY_HISTORY;
	const current = history.entries[history.index];
	if (current !== undefined) {
		if (sameLocation(current, location)) return history;
		if (
			current.kind === "worktree" &&
			location.kind === "worktree" &&
			current.project === location.project &&
			current.worktree === location.worktree
		) {
			if (current.view === undefined && location.view !== undefined) {
				return {
					entries: history.entries.with(history.index, location),
					index: history.index,
				};
			}
			if (current.view !== undefined && location.view === undefined) {
				return history;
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
