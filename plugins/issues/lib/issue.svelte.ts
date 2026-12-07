import { errorMessage } from "@yaa/contracts/errors";
import {
	gitIssuesProtocol,
	type IssueTrackerMatch,
} from "@yaa/contracts/issue-tracker";
import type { Disposable, ResultOut } from "@yaa/contracts/protocol";
import type { CheckoutContext, TypedCacheSnapshot } from "@yaa/plugin-api/ui";
import { type Absence, absenceOf } from "@yaa/ui";
import { isClosed } from "../issues.ts";

type Read = ResultOut<typeof gitIssuesProtocol, "issues.get">;

// One issue of the project's tracker, read from core's shared cache, and
// what can be done to it: comment, close or reopen, assign, label and edit
// (docs/spec/04-connectors.md). The worktree's issue panel and the overview's
// details show it; `dispose` stops reading it.
export const createIssue = (
	context: CheckoutContext,
	project: string,
	key: string | undefined,
) => {
	let match = $state.raw<IssueTrackerMatch | undefined | null>(null);
	let snapshot = $state.raw<TypedCacheSnapshot<Read>>();
	let busy = $state(false);
	let problem = $state<string>();
	let editing = $state(false);
	let title = $state("");
	let description = $state("");
	let comment = $state("");
	let labels = $state.raw<readonly string[]>();
	let people = $state.raw<readonly string[]>();
	let watching: (Disposable & { refresh(): Promise<void> }) | undefined;

	const fail = (reason: unknown) => {
		problem = errorMessage(reason);
	};

	const tracking = context.connectors.watchIssueTracker(project, (found) => {
		match = found;
		watching?.dispose();
		watching = undefined;
		snapshot = undefined;
		if (!found || key === undefined) return;
		watching = context.connectors.watch(
			{
				connector: found.connector,
				repository: found.repo.fullPath,
				resource: `issue/${key}`,
				protocol: gitIssuesProtocol,
				method: "issues.get",
				params: { repo: found.repo, key },
				priority: "active",
			},
			(next) => {
				snapshot = next;
			},
		);
	});

	const issue = $derived(snapshot?.data?.issue);
	const absence = $derived<Absence | undefined>(
		key === undefined ? { kind: "no-issue" } : absenceOf(match, snapshot),
	);
	const closed = $derived(issue !== undefined && isClosed(issue));

	const client = (found: IssueTrackerMatch) =>
		context.connectors.client(found.connector, gitIssuesProtocol);

	// A change at the tracker, then the cache's entries of the repository read
	// anew, so every view of the issue and the overview show it.
	const change = async (
		action: (found: IssueTrackerMatch, key: string) => Promise<void>,
	) => {
		if (busy || !match || !issue) return;
		busy = true;
		problem = undefined;
		try {
			await action(match, issue.key);
			await context.connectors.invalidate(match.connector, match.repo.fullPath);
		} catch (reason) {
			fail(reason);
		} finally {
			busy = false;
		}
	};

	const toggle = () =>
		change(async (found, key) => {
			await client(found).request("issues.setState", {
				repo: found.repo,
				key,
				state: closed ? "open" : "closed",
			});
		});
	const postComment = () =>
		change(async (found, key) => {
			if (comment.trim() === "") return;
			await client(found).request("issues.comment", {
				repo: found.repo,
				key,
				body: comment.trim(),
			});
			comment = "";
		});
	const save = () =>
		change(async (found, key) => {
			await client(found).request("issues.edit", {
				repo: found.repo,
				key,
				title: title.trim(),
				description,
			});
			editing = false;
		});
	const assign = (to: string | null) =>
		change(async (found, key) => {
			await client(found).request("issues.assign", {
				repo: found.repo,
				key,
				assignee: to,
			});
		});
	const label = (next: readonly string[]) =>
		change(async (found, key) => {
			await client(found).request("issues.setLabels", {
				repo: found.repo,
				key,
				labels: [...next],
			});
		});
	// The repository's labels and people, read when a picker first opens;
	// undefined until then.
	const loadLabels = () => {
		if (!match || labels !== undefined) return;
		const found = match;
		client(found)
			.request("issues.labels", { repo: found.repo })
			.then((result) => {
				labels = result.labels;
			}, fail);
	};
	const loadPeople = () => {
		if (!match || people !== undefined) return;
		const found = match;
		client(found)
			.request("issues.assignees", { repo: found.repo })
			.then((result) => {
				people = result.users;
			}, fail);
	};

	return {
		get issue() {
			return issue;
		},
		get absence() {
			return absence;
		},
		get closed() {
			return closed;
		},
		get busy() {
			return busy;
		},
		get problem() {
			return problem;
		},
		get editing() {
			return editing;
		},
		get title() {
			return title;
		},
		set title(text: string) {
			title = text;
		},
		get description() {
			return description;
		},
		set description(text: string) {
			description = text;
		},
		get comment() {
			return comment;
		},
		set comment(text: string) {
			comment = text;
		},
		// The labels the issue does not have yet, to add; undefined while they
		// are read.
		get otherLabels() {
			return labels?.filter((name) => !issue?.labels.includes(name));
		},
		get people() {
			return people;
		},
		startEdit() {
			if (!issue) return;
			title = issue.title;
			description = issue.description;
			editing = true;
		},
		cancelEdit() {
			editing = false;
		},
		toggle: () => void toggle(),
		postComment: () => void postComment(),
		save: () => void save(),
		assign: (to: string | null) => void assign(to),
		addLabel: (name: string) => void label([...(issue?.labels ?? []), name]),
		removeLabel: (name: string) =>
			void label((issue?.labels ?? []).filter((one) => one !== name)),
		loadLabels,
		loadPeople,
		open() {
			if (issue) window.open(issue.url);
		},
		refresh() {
			watching?.refresh().catch(fail);
		},
		fail,
		clearProblem() {
			problem = undefined;
		},
		signIn: () => context.openSettings("connectors"),
		dispose() {
			tracking.dispose();
			watching?.dispose();
		},
	};
};

export type Issue = ReturnType<typeof createIssue>;
