import type { ConnectorErrorKind } from "@yaa/contracts/connectors";
import {
	type IssueTrackerMatch,
	issueLabel,
} from "@yaa/contracts/issue-tracker";

// What of a cache entry says why there is nothing to show.
type Entry = {
	data?: unknown;
	status: "idle" | "loading" | "ready" | "error";
	error?: string | undefined;
	errorKind?: ConnectorErrorKind | undefined;
};

// Why there is no issue to show: the tracker is not known yet or not chosen,
// its connector is signed out or failed, or the worktree has no issue.
export type Absence =
	| { kind: "loading" }
	| { kind: "none" }
	| { kind: "no-issue" }
	| { kind: "signed-out" }
	| { kind: "failed"; problem: string };

// `match` is null while the project's tracker is being found, and undefined
// when it has none. Nothing is missing once the cache has data, whatever it
// reported after.
export const absenceOf = (
	match: IssueTrackerMatch | undefined | null,
	snapshot: Entry | undefined,
): Absence | undefined => {
	if (match === null) return { kind: "loading" };
	if (match === undefined) return { kind: "none" };
	if (snapshot?.data !== undefined) return undefined;
	if (snapshot?.status === "error") {
		return snapshot.errorKind === "auth"
			? { kind: "signed-out" }
			: { kind: "failed", problem: snapshot.error ?? "Failed" };
	}
	return { kind: "loading" };
};

// What a worktree's issue panel says in its header while folded: the issue's
// key and title, or that the worktree has none, when the panel folds itself.
export const issueSummary = (
	absence: Absence | undefined,
	issue: { key: string; title: string } | undefined,
): string | undefined => {
	if (absence?.kind === "no-issue") return "No issue linked";
	return issue && `${issueLabel(issue.key)} · ${issue.title}`;
};
