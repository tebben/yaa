import {
	gitIssuesProtocol,
	type IssueSummary,
	type IssueTrackerMatch,
} from "@yaa/contracts/issue-tracker";
import type { Disposable } from "@yaa/contracts/protocol";
import type { PanelContext } from "@yaa/plugin-api/ui";
import { onDestroy } from "svelte";

// The open issues of the project's issue tracker, which the start card
// offers as references. Call while the component sets up.
export const createTrackerIssues = (panel: PanelContext) => {
	let match = $state.raw<IssueTrackerMatch | undefined | null>(null);
	let issues = $state.raw<readonly IssueSummary[]>([]);
	let loading = $state(false);
	let issuesWatch: Disposable | undefined;
	const trackerWatch = panel.connectors.watchIssueTracker(
		panel.project.id,
		(found) => {
			match = found;
			issuesWatch?.dispose();
			issuesWatch = undefined;
			issues = [];
			if (!found) {
				loading = false;
				return;
			}
			loading = true;
			issuesWatch = panel.connectors.watch(
				{
					connector: found.connector,
					repository: found.repo.fullPath,
					resource: "issues/open",
					protocol: gitIssuesProtocol,
					method: "issues.list",
					params: { repo: found.repo, state: "open" },
					priority: "background",
				},
				(snapshot) => {
					if (snapshot.data !== undefined) {
						issues = snapshot.data.issues;
						loading = false;
					} else if (snapshot.status === "error") {
						loading = false;
					}
				},
			);
		},
	);
	onDestroy(() => {
		issuesWatch?.dispose();
		trackerWatch.dispose();
	});
	return {
		get issues() {
			return issues;
		},
		get loading() {
			return loading;
		},
		get hasTracker() {
			return match != null;
		},
	};
};
