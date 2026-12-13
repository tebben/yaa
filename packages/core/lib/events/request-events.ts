import type { AppEvent } from "@yaa/contracts/app-events";
import { checksTone, latestByBranch } from "@yaa/contracts/change-requests";
import type { Project } from "@yaa/contracts/projects";
import type { ChangeRequest } from "@yaa/contracts/source-control";
import {
	finishedChecks,
	type SeenChecks,
} from "../notifications/finished-checks.ts";

// What the last lists of each project's requests showed.
export type SeenRequests = {
	// When the project's requests were first listed.
	since: ReadonlyMap<string, number>;
	// The request number each worktree had.
	numbers: ReadonlyMap<string, number>;
	checks: ReadonlyMap<string, SeenChecks>;
};

export const noRequestsSeen = (): SeenRequests => ({
	since: new Map(),
	numbers: new Map(),
	checks: new Map(),
});

// The app events a new list of a project's requests means
// (docs/spec/10-workflows.md, Triggers): a worktree's branch got an open
// request made after yaa first listed the project, or its checks finished.
// The first list of a project only remembers.
export const requestEvents = (
	seen: SeenRequests,
	project: Project,
	requests: readonly ChangeRequest[],
	now: number,
): { seen: SeenRequests; events: AppEvent[] } => {
	const since = seen.since.get(project.id);
	const latest = latestByBranch(requests);
	const numbers = new Map(seen.numbers);
	const events: AppEvent[] = [];
	for (const { id, index, branch, archived, issue } of project.worktrees) {
		const request = latest.get(branch);
		if (index === 0 || archived || request === undefined) continue;
		const before = numbers.get(id);
		numbers.set(id, request.number);
		if (
			since !== undefined &&
			before !== request.number &&
			request.createdAt > since &&
			(request.state === "open" || request.state === "draft")
		) {
			events.push({
				type: "change.opened",
				project: project.id,
				worktree: id,
				issue: issue ?? null,
				number: request.number,
				title: request.title,
				url: request.url,
			});
		}
	}
	const checks = finishedChecks(seen.checks, project, requests);
	for (const { worktree, checks: jobs } of checks.finished) {
		const number = numbers.get(worktree);
		if (number === undefined) continue;
		events.push({
			type: "checks.finished",
			project: project.id,
			worktree,
			issue: project.worktrees.find(({ id }) => id === worktree)?.issue ?? null,
			number,
			passed: checksTone(jobs) === "passed",
		});
	}
	return {
		seen: {
			since:
				since === undefined
					? new Map([...seen.since, [project.id, now]])
					: seen.since,
			numbers,
			checks: checks.seen,
		},
		events,
	};
};
