import { latestByBranch } from "@yaa/contracts/change-requests";
import type { Project } from "@yaa/contracts/projects";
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
	return project.worktrees.flatMap(({ id, index, branch, settled }) => {
		const request = latest.get(branch);
		return index > 0 && !settled && request?.state === "merged"
			? [{ worktree: id, number: request.number, title: request.title }]
			: [];
	});
};

type MergeWatcherOptions = {
	projects(): readonly Project[];
	sourceControl(project: string): Promise<SourceControlMatch | null>;
	// Marks the worktree done, as the user does, saying which request merged.
	markDone(merged: MergedWorktree): void;
	// A request of the worktree's branch merged while core watched it.
	merged(merged: MergedWorktree): void;
};

// Sets a worktree done when its branch's request is merged
// (docs/spec/02-worktrees.md), from the requests the polling cache holds.
// Each merged request is handled once while core runs, and announced only
// when it was seen unmerged before, so starting the app with an old merge
// marks the worktree without asking about it again.
export const createMergeWatcher = ({
	projects,
	sourceControl,
	markDone,
	merged,
}: MergeWatcherOptions) => {
	const handled = new Set<string>();
	const seenOpen = new Set<string>();
	return async (event: CacheChangedEvent) => {
		if (event.resource !== REQUESTS_RESOURCE) return;
		const parsed = listed.safeParse(event.snapshot.data);
		if (!parsed.success) return;
		const { requests } = parsed.data;
		const key = (number: number) =>
			`${event.connector}\0${event.repository}\0${number}`;
		for (const request of requests) {
			if (request.state !== "merged") seenOpen.add(key(request.number));
		}
		for (const project of projects()) {
			const match = await sourceControl(project.id).catch(() => null);
			if (
				match?.connector !== event.connector ||
				match.repo.fullPath !== event.repository
			) {
				continue;
			}
			for (const done of mergedWorktrees(project, requests)) {
				const id = key(done.number);
				if (handled.has(id)) continue;
				handled.add(id);
				markDone(done);
				if (seenOpen.has(id)) merged(done);
			}
		}
	};
};
