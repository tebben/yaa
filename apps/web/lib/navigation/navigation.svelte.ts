import {
	EMPTY_HISTORY,
	type NavigationLocation,
	recordLocation,
	stepHistory,
} from "./navigation-history.ts";

type NavigationOptions = {
	current(): NavigationLocation | undefined;
	resolve(entry: NavigationLocation): NavigationLocation | undefined;
	apply(
		target: NavigationLocation,
		isCurrent: () => boolean,
	): Promise<void> | undefined;
};

// Session navigation history across sections (with the page a plugin's
// shows), project overviews, worktrees (with their active view) and settings
// pages (docs/spec/01-ui-layout-theming.md).
export const createNavigation = ({
	current,
	resolve,
	apply,
}: NavigationOptions) => {
	// Non-reactive: read on commands only, never by markup.
	let history = EMPTY_HISTORY;
	let jumpToken = 0;
	let pendingJump: { token: number; target: NavigationLocation } | undefined;

	const record = (
		location: NavigationLocation | undefined,
		replace = false,
	) => {
		if (location === undefined) return;
		if (pendingJump !== undefined) {
			if (
				pendingJump.target.kind === "worktree" &&
				location.kind === "worktree" &&
				pendingJump.target.project === location.project &&
				pendingJump.target.worktree === location.worktree
			) {
				return;
			}
			jumpToken += 1;
			pendingJump = undefined;
		}
		history = recordLocation(history, location, { replace });
	};

	const step = (direction: -1 | 1) => {
		const next = stepHistory(history, direction, resolve, current());
		if (next === undefined) return;
		history = next.history;
		const token = ++jumpToken;
		pendingJump = undefined;
		const done = apply(next.target, () => jumpToken === token);
		if (done !== undefined) {
			pendingJump = { token, target: next.target };
			void done.finally(() => {
				if (pendingJump?.token === token) pendingJump = undefined;
			});
		}
	};

	return {
		record,
		back: () => step(-1),
		forward: () => step(1),
	};
};

export type NavigationController = ReturnType<typeof createNavigation>;
