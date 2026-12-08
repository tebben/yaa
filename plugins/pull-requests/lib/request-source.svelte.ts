import { errorMessage } from "@yaa/contracts/errors";
import {
	type ChangeRequest,
	requestResource,
	type SourceControlMatch,
	sourceControlProtocol,
} from "@yaa/contracts/source-control";
import type { FooterItemContext, ViewContext } from "@yaa/plugin-api/ui";

type SourceContext = Pick<
	ViewContext | FooterItemContext,
	"worktree" | "project" | "connectors"
>;

// Why there is nothing to show: no remote a connector serves, a connector
// that is signed out, or one that failed.
export type Absence =
	| { kind: "loading" }
	| { kind: "no-remote" }
	| { kind: "signed-out"; connector: string }
	| { kind: "failed"; problem: string };

// The change request of the worktree's branch, as core's shared cache holds
// it: polled fast while its checks run, and shared with the footer chip and
// the panel, so two views of it cost one call (docs/spec/04-connectors.md).
export const createRequestSource = ({
	worktree,
	project,
	connectors,
}: SourceContext) => {
	let match = $state.raw<SourceControlMatch>();
	let request = $state.raw<ChangeRequest | null>();
	let absence = $state.raw<Absence>({ kind: "loading" });
	let refreshing = $state(false);
	let watching: { refresh(): Promise<void> } | undefined;

	connectors.sourceControlFor(project.id).then(
		(found) => {
			if (found === undefined) {
				absence = { kind: "no-remote" };
				return;
			}
			match = found;
			watching = connectors.watch(
				{
					connector: found.connector,
					repository: found.repo.fullPath,
					resource: requestResource(worktree.branch),
					protocol: sourceControlProtocol,
					method: "sc.getRequest",
					params: { repo: found.repo, branch: worktree.branch },
					priority: "active",
				},
				(snapshot) => {
					if (snapshot.data !== undefined) {
						request = snapshot.data.request;
						absence = { kind: "loading" };
						return;
					}
					if (snapshot.status !== "error") return;
					absence =
						snapshot.errorKind === "auth"
							? { kind: "signed-out", connector: found.connector }
							: { kind: "failed", problem: snapshot.error ?? "Failed" };
				},
			);
		},
		(reason: unknown) => {
			absence = { kind: "failed", problem: errorMessage(reason) };
		},
	);

	return {
		get match() {
			return match;
		},
		// Undefined until the first read; null when the branch has none.
		get request() {
			return request;
		},
		get absence() {
			return absence;
		},
		get refreshing() {
			return refreshing;
		},
		// The host's words: "pull request", "merge request".
		get terms() {
			return (
				match?.terms ?? {
					singular: "pull request",
					plural: "pull requests",
					short: "PR",
				}
			);
		},
		async refresh() {
			refreshing = true;
			try {
				await watching?.refresh();
			} finally {
				refreshing = false;
			}
		},
		// Reads the cache entry again after a change made here.
		async changed() {
			if (match === undefined) return;
			await connectors.invalidate(match.connector, match.repo.fullPath);
		},
	};
};

export type RequestSource = ReturnType<typeof createRequestSource>;
