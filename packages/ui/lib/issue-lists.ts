import type { Worktree } from "@yaa/contracts/projects";

// What every issue tracker's lists and panels do alike.

// The worktree started from the issue, if there is one.
export const worktreeOfIssue = (
	worktrees: readonly Worktree[],
	tracker: string,
	key: string,
): Worktree | undefined =>
	worktrees.find(
		({ issue, index }) =>
			index > 0 && issue?.tracker === tracker && issue.key === key,
	);

const UNITS: readonly [name: string, seconds: number][] = [
	["d", 86_400],
	["h", 3_600],
	["m", 60],
];

// How long before `now` a time was, in its largest unit: "3h"; undefined
// under a minute.
export const age = (time: number, now: number): string | undefined => {
	const seconds = Math.max(0, Math.floor((now - time) / 1000));
	const unit = UNITS.find(([, size]) => seconds >= size);
	return unit && `${Math.floor(seconds / unit[1])}${unit[0]}`;
};

// The same with "ago": "3h ago", or "just now".
export const ago = (time: number, now: number): string => {
	const since = age(time, now);
	return since === undefined ? "just now" : `${since} ago`;
};
