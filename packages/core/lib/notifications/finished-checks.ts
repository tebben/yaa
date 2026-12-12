import {
	type ChecksTone,
	checksTone,
	latestByBranch,
} from "@yaa/contracts/change-requests";
import type { Project } from "@yaa/contracts/projects";
import type { ChangeRequest, CheckJob } from "@yaa/contracts/source-control";

// How a worktree's request's checks stood when last listed.
export type SeenChecks = { number: number; headSha: string; tone: ChecksTone };

export type FinishedChecks = { worktree: string; checks: readonly CheckJob[] };

// The worktrees whose request's checks finished since the last list of the
// project's requests: the same request and head, running then, passed or
// failed now. A request seen for the first time is only remembered, so the
// first list after a start, a push or a new request says nothing. Returns
// what to remember for the next list.
export const finishedChecks = (
	seen: ReadonlyMap<string, SeenChecks>,
	project: Project,
	requests: readonly ChangeRequest[],
): { seen: Map<string, SeenChecks>; finished: FinishedChecks[] } => {
	const latest = latestByBranch(requests);
	const next = new Map(seen);
	const finished: FinishedChecks[] = [];
	for (const { id, index, branch, archived } of project.worktrees) {
		const request = latest.get(branch);
		if (index === 0 || archived || request === undefined) continue;
		const now: SeenChecks = {
			number: request.number,
			headSha: request.headSha,
			tone: checksTone(request.checks),
		};
		const before = seen.get(id);
		next.set(id, now);
		if (
			before?.number === now.number &&
			before.headSha === now.headSha &&
			before.tone === "running" &&
			(now.tone === "passed" || now.tone === "failed")
		) {
			finished.push({ worktree: id, checks: request.checks });
		}
	}
	return { seen: next, finished };
};
