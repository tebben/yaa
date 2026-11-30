import type { RepoState } from "@yaa/contracts/git";

// How old a fetch gets before the next one runs by itself.
export const FETCH_EVERY_MS = 3 * 60 * 1000;

// Whether to fetch by itself now; `tried` is when this view last tried, which
// a fetch that failed does not show in the state.
export const fetchDue = (
	state: RepoState | undefined,
	tried: number,
	now: number,
): boolean =>
	state !== undefined &&
	state.publishRemote !== null &&
	state.task === null &&
	now - Math.max(state.fetchedAt ?? 0, tried) >= FETCH_EVERY_MS;
