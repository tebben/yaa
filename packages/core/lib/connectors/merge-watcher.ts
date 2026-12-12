import { latestByBranch } from "@yaa/contracts/change-requests";
import type { Project, WorktreeRequest } from "@yaa/contracts/projects";
import type {
	ChangeRequest,
	SourceControlMatch,
} from "@yaa/contracts/source-control";
import {
	REQUESTS_RESOURCE,
	sourceControlProtocol,
} from "@yaa/contracts/source-control";
import type { CacheChangedEvent } from "./connector-cache.ts";

export type MergedWorktree = {
	worktree: string;
	number: number;
	title: string;
};

const listed = sourceControlProtocol.requests["sc.listRequests"].result;

// The worktrees, other than the main checkout, whose branch has a merged
// request among `requests`; the latest request of a branch counts.
export const mergedWorktrees = (
	project: Project,
	requests: readonly ChangeRequest[],
): MergedWorktree[] => {
	const latest = latestByBranch(requests);
	return project.worktrees.flatMap(({ id, index, branch, archived }) => {
		const request = latest.get(branch);
		return index > 0 && !archived && request?.state === "merged"
			? [{ worktree: id, number: request.number, title: request.title }]
			: [];
	});
};

// The latest request of each worktree's branch, archived ones included,
// other than the main checkout's, to keep with the worktree.
export const worktreeRequests = (
	project: Project,
	requests: readonly ChangeRequest[],
): { worktree: string; request: WorktreeRequest }[] => {
	const latest = latestByBranch(requests);
	return project.worktrees.flatMap(({ id, index, branch }) => {
		const found = latest.get(branch);
		return index > 0 && found !== undefined
			? [
					{
						worktree: id,
						request: {
							number: found.number,
							state: found.state,
							url: found.url,
							headSha: found.headSha,
						},
					},
				]
			: [];
	});
};

type MergeWatcherOptions = {
	projects(): readonly Project[];
	sourceControl(project: string): Promise<SourceControlMatch | null>;
	// Marks the worktree done, as the user does, saying which request merged.
	markDone(merged: MergedWorktree): void;
	// Keeps the latest request of the worktree's branch with it.
	record(worktree: string, request: WorktreeRequest): void;
	// The project's repository holds a merge core has not fetched yet.
	merged(project: Project): void;
	// The project's requests, as the cache just read them.
	listed(project: Project, requests: readonly ChangeRequest[]): void;
};

// Keeps each worktree's latest request, sets a worktree done when its
// branch's request is merged (docs/spec/02-worktrees.md), and has the
// project's repository fetched when any of its requests merged, from the
// requests the polling cache holds. Each merged request is handled once while
// core runs; the first list core reads counts as new. Each project's list
// is passed on too.
export const createMergeWatcher = ({
	projects,
	sourceControl,
	markDone,
	record,
	merged,
	listed: onListed,
}: MergeWatcherOptions) => {
	const handled = new Set<string>();
	const fetched = new Set<string>();
	return async (event: CacheChangedEvent) => {
		if (event.resource !== REQUESTS_RESOURCE) return;
		const parsed = listed.safeParse(event.snapshot.data);
		if (!parsed.success) return;
		const { requests } = parsed.data;
		const key = (number: number) =>
			`${event.connector}\0${event.repository}\0${number}`;
		for (const project of projects()) {
			const match = await sourceControl(project.id).catch(() => null);
			if (
				match?.connector !== event.connector ||
				match.repo.fullPath !== event.repository
			) {
				continue;
			}
			for (const { worktree, request } of worktreeRequests(project, requests)) {
				record(worktree, request);
			}
			for (const done of mergedWorktrees(project, requests)) {
				const id = key(done.number);
				if (handled.has(id)) continue;
				handled.add(id);
				markDone(done);
			}
			const unfetched = requests.filter(
				({ number, state }) => state === "merged" && !fetched.has(key(number)),
			);
			for (const { number } of unfetched) fetched.add(key(number));
			if (unfetched.length > 0) merged(project);
			onListed(project, requests);
		}
	};
};
