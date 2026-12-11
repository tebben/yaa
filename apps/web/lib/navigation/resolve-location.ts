import type { NavigationLocation } from "./navigation-history.ts";

// What there is to go back to: the listed projects and their worktrees, each
// worktree's views, the settings pages and the sections.
export type KnownPlaces = {
	projects: readonly {
		id: string;
		worktrees: readonly { id: string; archived: boolean }[];
	}[];
	views(worktree: string): readonly { id: string }[];
	currentView(worktree: string): string | undefined;
	settingsPages: readonly { id: string }[];
	sections: readonly { id: string }[];
};

// A history entry as it can be shown now: undefined when what it showed is
// gone, and a worktree's entry on another view when its view was closed.
export const resolveLocation = (
	entry: NavigationLocation,
	known: KnownPlaces,
): NavigationLocation | undefined => {
	switch (entry.kind) {
		case "overview":
			return known.projects.some(({ id }) => id === entry.project)
				? entry
				: undefined;
		case "worktree": {
			const project = known.projects.find(({ id }) => id === entry.project);
			const worktree = project?.worktrees.find(
				({ id, archived }) => id === entry.worktree && !archived,
			);
			if (worktree === undefined) return undefined;
			const available = known.views(entry.worktree);
			if (available.length === 0) return entry;
			if (
				entry.view !== undefined &&
				available.some(({ id }) => id === entry.view)
			) {
				return entry;
			}
			const fallback = known.currentView(entry.worktree) ?? available[0]?.id;
			return {
				kind: "worktree",
				project: entry.project,
				worktree: entry.worktree,
				...(fallback === undefined ? {} : { view: fallback }),
			};
		}
		case "settings":
			return known.settingsPages.some(({ id }) => id === entry.page)
				? entry
				: undefined;
		case "section":
			if (entry.section === "projects") {
				return known.projects.length === 0 ? entry : undefined;
			}
			return known.sections.some(({ id }) => id === entry.section)
				? entry
				: undefined;
	}
};
