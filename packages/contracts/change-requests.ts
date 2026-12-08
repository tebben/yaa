// What a change request says in words, and what is asked of an agent about a
// failed job (docs/spec/06-git-review-pr.md). Pure, so the pull requests
// plugin, the left menu and the overview read a request the same way.

import type { WorktreeRequest } from "./projects.ts";
import type {
	ChangeRequest,
	ChangeRequestState,
	CheckJob,
	CheckStatus,
} from "./source-control.ts";

// How a request's checks stand as a whole: one failed job decides, then one
// that has not finished.
export type ChecksTone = "none" | "failed" | "running" | "passed";

export type CheckTally = Record<CheckStatus, number> & { total: number };

export const tallyChecks = (checks: readonly CheckJob[]): CheckTally => {
	const tally: CheckTally = {
		total: checks.length,
		queued: 0,
		running: 0,
		passed: 0,
		failed: 0,
		cancelled: 0,
		skipped: 0,
	};
	for (const { status } of checks) tally[status] += 1;
	return tally;
};

export const checksTone = (checks: readonly CheckJob[]): ChecksTone => {
	const tally = tallyChecks(checks);
	if (tally.total === 0) return "none";
	if (tally.failed > 0) return "failed";
	if (tally.running > 0 || tally.queued > 0) return "running";
	return "passed";
};

// Jobs that count as finished well: a skipped one is not a failure.
const settledWell = (tally: CheckTally) => tally.passed + tally.skipped;

// The order the headline names the states in: what needs looking at first.
const HEADLINE: readonly CheckStatus[] = [
	"failed",
	"running",
	"queued",
	"passed",
	"skipped",
	"cancelled",
];

// The checks spelled out, so a skipped one never reads as one still to run:
// "1 failed · 4 passed", "5 passed · 2 skipped".
export const checksHeadline = (checks: readonly CheckJob[]): string => {
	const tally = tallyChecks(checks);
	if (tally.total === 0) return "No checks";
	return HEADLINE.filter((status) => tally[status] > 0)
		.map((status) => `${tally[status]} ${status}`)
		.join(" · ");
};

// What the footer chip and a narrow row show: "2/4", "1 failed", "5/5".
export const checksShort = (checks: readonly CheckJob[]): string => {
	const tally = tallyChecks(checks);
	if (tally.total === 0) return "";
	if (tally.failed > 0) return `${tally.failed} failed`;
	return `${settledWell(tally)}/${tally.total}`;
};

const ORDER: Record<CheckStatus, number> = {
	failed: 0,
	running: 1,
	queued: 2,
	cancelled: 3,
	passed: 4,
	skipped: 5,
};

// Failed jobs first, then those not finished, then the rest; by name inside
// each, so the list does not jump while the jobs run.
export const orderChecks = (checks: readonly CheckJob[]): CheckJob[] =>
	[...checks].sort(
		(a, b) => ORDER[a.status] - ORDER[b.status] || a.name.localeCompare(b.name),
	);

// The jobs under their workflow's name, the workflow of the first job in
// `orderChecks` first. A job without one goes under the empty name.
export const groupChecks = (
	checks: readonly CheckJob[],
): { workflow: string; jobs: CheckJob[] }[] => {
	const groups = new Map<string, CheckJob[]>();
	for (const job of orderChecks(checks)) {
		const key = job.workflow ?? "";
		groups.set(key, [...(groups.get(key) ?? []), job]);
	}
	return [...groups].map(([workflow, jobs]) => ({ workflow, jobs }));
};

// "24s", "1m 08s", "1h 02m".
export const formatDuration = (seconds: number): string => {
	const total = Math.round(seconds);
	const hours = Math.floor(total / 3600);
	const minutes = Math.floor((total % 3600) / 60);
	const rest = total % 60;
	if (hours > 0) return `${hours}h ${String(minutes).padStart(2, "0")}m`;
	if (minutes > 0) return `${minutes}m ${String(rest).padStart(2, "0")}s`;
	return `${rest}s`;
};

export type Answer = {
	tone: "good" | "bad" | "wait" | "idle" | "attention";
	text: string;
	detail?: string;
};

export const reviewAnswer = (request: ChangeRequest): Answer => {
	switch (request.reviewState) {
		case "approved":
			return { tone: "good", text: "Approved" };
		case "changes-requested":
			return { tone: "attention", text: "Changes were requested" };
		case "commented":
			return { tone: "idle", text: "Reviewers commented" };
		case "pending":
			return { tone: "wait", text: "Waiting for a review" };
		case "none":
			return { tone: "idle", text: "No review asked for" };
	}
};

// Why merging is not offered, or undefined when it is. Draft first, since
// everything else waits on it.
export const mergeBlocker = (request: ChangeRequest): string | undefined => {
	if (request.state === "merged" || request.state === "closed") {
		return "The request is closed";
	}
	if (request.state === "draft") return "Mark it ready for review first";
	if (request.mergeability === "conflicting") {
		return `It conflicts with ${request.targetBranch}`;
	}
	if (request.canMerge) return undefined;
	const tone = checksTone(request.checks);
	if (tone === "failed") return "A check failed";
	if (tone === "running") return "Merging opens when the checks pass";
	if (request.reviewState === "changes-requested") {
		return "Changes were requested";
	}
	if (request.mergeability === "checking") return "The host is still checking";
	return "The host does not allow merging yet";
};

export const mergeAnswer = (request: ChangeRequest): Answer => {
	const blocker = mergeBlocker(request);
	if (blocker === undefined) {
		return {
			tone: "good",
			text: "Ready",
			detail: `No conflicts with ${request.targetBranch}`,
		};
	}
	if (request.state === "draft") {
		return { tone: "idle", text: "Draft", detail: blocker };
	}
	if (request.mergeability === "conflicting") {
		return { tone: "bad", text: "Conflicts", detail: blocker };
	}
	if (checksTone(request.checks) === "running") {
		return { tone: "wait", text: "Waiting for the checks" };
	}
	return { tone: "bad", text: "Blocked", detail: blocker };
};

// The local branch a request is worked on: its own branch, or for a fork's
// request, whose branch may clash with one of ours, `pr-<number>`.
export const localBranch = (
	request: Pick<ChangeRequest, "number" | "sourceBranch" | "sourceRepo">,
): string =>
	request.sourceRepo === undefined
		? request.sourceBranch
		: `pr-${request.number}`;

// The latest request of each local branch, by when it was made: an old one
// that was closed does not count once the branch has a newer one.
export const latestByBranch = (
	requests: readonly ChangeRequest[],
): Map<string, ChangeRequest> => {
	const latest = new Map<string, ChangeRequest>();
	for (const request of requests) {
		const branch = localBranch(request);
		const current = latest.get(branch);
		if (current === undefined || request.createdAt > current.createdAt) {
			latest.set(branch, request);
		}
	}
	return latest;
};

// What the left menu and the overview's Worktrees panel show of a request.
export type RequestBadge = {
	state: ChangeRequestState;
	number: number;
	checks: ChecksTone;
};

export const requestBadge = (request: ChangeRequest): RequestBadge => ({
	state: request.state,
	number: request.number,
	checks: request.state === "merged" ? "none" : checksTone(request.checks),
});

// The badge of a worktree: its branch's request in the host's list, else
// the one core kept for it, which says nothing of checks. A removed
// worktree has only the kept one: its branch name may be in use again.
export const worktreeBadge = (
	live: ReadonlyMap<string, RequestBadge>,
	{
		branch,
		request,
	}: { branch: string; request?: WorktreeRequest | null | undefined },
	removed = false,
): RequestBadge | undefined => {
	const found = removed ? undefined : live.get(branch);
	if (found !== undefined) return found;
	return request
		? { state: request.state, number: request.number, checks: "none" }
		: undefined;
};

// A badge in words: "merged", "draft", "checks failed".
export const requestLabel = ({ state, checks }: RequestBadge): string => {
	if (state !== "open") return state;
	if (checks === "failed") return "checks failed";
	if (checks === "running") return "checks running";
	if (checks === "passed") return "checks passed";
	return "open";
};

// The badge of each branch's latest request.
export const badgesByBranch = (
	requests: readonly ChangeRequest[],
): Map<string, RequestBadge> =>
	new Map(
		[...latestByBranch(requests)].map(([branch, request]) => [
			branch,
			requestBadge(request),
		]),
	);

// The most characters of a job's log sent to an agent.
export const MAX_LOG = 20_000;

// A log's end, which is where a failure is: cut at a line, with a note.
export const logEnd = (log: string, max = MAX_LOG): string => {
	if (log.length <= max) return log;
	const tail = log.slice(-max);
	const cut = tail.indexOf("\n");
	return `[earlier lines cut]\n${cut === -1 ? tail : tail.slice(cut + 1)}`;
};

// What the active chat is asked about a failed job, as resolving conflicts
// is asked.
export const fixRequest = (
	request: Pick<ChangeRequest, "number" | "headSha" | "sourceBranch">,
	job: Pick<CheckJob, "name" | "workflow" | "url">,
	log: string,
	terms: { singular: string },
): string =>
	[
		`A check of this branch's ${terms.singular} #${request.number} failed. Find the cause and fix it in the code.`,
		"Do not commit, push or re-run the check. I will review the changes.",
		"",
		`Job: ${job.name}${job.workflow === undefined ? "" : ` (${job.workflow})`}`,
		`Commit: ${request.headSha}`,
		`Branch: ${request.sourceBranch}`,
		...(job.url === undefined ? [] : [`Link: ${job.url}`]),
		"",
		"The end of its log:",
		"```",
		logEnd(log).trimEnd(),
		"```",
	].join("\n");
