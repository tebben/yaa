import type { ConnectorErrorKind } from "@yaa/contracts/connectors";
import { errorMessage } from "@yaa/contracts/errors";
import type { IssueTrackerMatch } from "@yaa/contracts/issue-tracker";
import type { Disposable } from "@yaa/contracts/protocol";
import { type Absence, absenceOf } from "./issue-absence.ts";

// A cache entry holding one issue, as a view's connectors watch it.
export type IssueEntry<I> = {
	status: "idle" | "loading" | "ready" | "error";
	data?: { issue: I } | undefined;
	error?: string | undefined;
	errorKind?: ConnectorErrorKind | undefined;
};

type Watching = Disposable & { refresh(): Promise<void> };

// What of a view's connectors an issue needs.
type TrackerConnectors = {
	watchIssueTracker(
		projectId: string,
		listener: (match: IssueTrackerMatch | undefined) => void,
	): Disposable;
	invalidate(connector: string, repository?: string): Promise<void>;
};

type TrackedIssueOptions<I> = {
	connectors: TrackerConnectors;
	project: string;
	// Undefined for a worktree that has no issue.
	key: string | undefined;
	// Watches the issue in core's shared cache, through the tracker's protocol.
	watch(
		found: IssueTrackerMatch,
		key: string,
		listener: (entry: IssueEntry<I>) => void,
	): Watching;
};

// One issue of the project's tracker, read from core's shared cache, with
// what every tracker's issue view does around it: why it is missing, one
// change at a time with the tracker read anew after it, and the last
// problem (docs/spec/04-connectors.md). `dispose` stops reading it.
export const createTrackedIssue = <I extends { key: string }>({
	connectors,
	project,
	key,
	watch,
}: TrackedIssueOptions<I>) => {
	let match = $state.raw<IssueTrackerMatch | undefined | null>(null);
	let entry = $state.raw<IssueEntry<I>>();
	let busy = $state(false);
	let problem = $state<string>();
	let watching: Watching | undefined;

	const fail = (reason: unknown) => {
		problem = errorMessage(reason);
	};

	const tracking = connectors.watchIssueTracker(project, (found) => {
		match = found;
		watching?.dispose();
		watching = undefined;
		entry = undefined;
		if (!found || key === undefined) return;
		watching = watch(found, key, (next) => {
			entry = next;
		});
	});

	const issue = $derived(entry?.data?.issue);
	const absence = $derived<Absence | undefined>(
		key === undefined ? { kind: "no-issue" } : absenceOf(match, entry),
	);

	return {
		get issue() {
			return issue;
		},
		get absence() {
			return absence;
		},
		get busy() {
			return busy;
		},
		get problem() {
			return problem;
		},
		// The tracker, once found; what to read lists from, such as labels.
		get match() {
			return match ?? undefined;
		},
		// A change at the tracker, one at a time, then the cache's entries of
		// the repository read anew, so every view of the issue shows it.
		async change(
			action: (found: IssueTrackerMatch, key: string) => Promise<void>,
		) {
			if (busy || !match || !issue) return;
			busy = true;
			problem = undefined;
			try {
				await action(match, issue.key);
				await connectors.invalidate(match.connector, match.repo.fullPath);
			} catch (reason) {
				fail(reason);
			} finally {
				busy = false;
			}
		},
		refresh() {
			watching?.refresh().catch(fail);
		},
		fail,
		clearProblem() {
			problem = undefined;
		},
		dispose() {
			tracking.dispose();
			watching?.dispose();
		},
	};
};

export type TrackedIssue<I extends { key: string }> = ReturnType<
	typeof createTrackedIssue<I>
>;
