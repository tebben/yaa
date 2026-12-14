import {
	gitIssuesProtocol,
	type IssueTrackerMatch,
} from "@yaa/contracts/issue-tracker";
import type { ResultOut } from "@yaa/contracts/protocol";
import type { CheckoutContext } from "@yaa/plugin-api/ui";
import { createTrackedIssue } from "@yaa/ui";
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
	const tracked = createTrackedIssue<Read["issue"]>({
		connectors: context.connectors,
		project,
		key,
		watch: (found, key, listener) =>
			context.connectors.watch(
				{
					connector: found.connector,
					repository: found.repo.fullPath,
					resource: `issue/${key}`,
					protocol: gitIssuesProtocol,
					method: "issues.get",
					params: { repo: found.repo, key },
					priority: "active",
				},
				listener,
			),
	});
	let editing = $state(false);
	let title = $state("");
	let description = $state("");
	let comment = $state("");
	let labels = $state.raw<readonly string[]>();
	let people = $state.raw<readonly string[]>();

	const issue = $derived(tracked.issue);
	const closed = $derived(issue !== undefined && isClosed(issue));

	const client = (found: IssueTrackerMatch) =>
		context.connectors.client(found.connector, gitIssuesProtocol);

	const toggle = () =>
		tracked.change(async (found, key) => {
			await client(found).request("issues.setState", {
				repo: found.repo,
				key,
				state: closed ? "open" : "closed",
			});
		});
	const postComment = () =>
		tracked.change(async (found, key) => {
			if (comment.trim() === "") return;
			await client(found).request("issues.comment", {
				repo: found.repo,
				key,
				body: comment.trim(),
			});
			comment = "";
		});
	const save = () =>
		tracked.change(async (found, key) => {
			await client(found).request("issues.edit", {
				repo: found.repo,
				key,
				title: title.trim(),
				description,
			});
			editing = false;
		});
	const assign = (to: string | null) =>
		tracked.change(async (found, key) => {
			await client(found).request("issues.assign", {
				repo: found.repo,
				key,
				assignee: to,
			});
		});
	const label = (next: readonly string[]) =>
		tracked.change(async (found, key) => {
			await client(found).request("issues.setLabels", {
				repo: found.repo,
				key,
				labels: [...next],
			});
		});
	// The repository's labels and people, read when a picker first opens;
	// undefined until then.
	const loadLabels = () => {
		const found = tracked.match;
		if (!found || labels !== undefined) return;
		client(found)
			.request("issues.labels", { repo: found.repo })
			.then((result) => {
				labels = result.labels;
			}, tracked.fail);
	};
	const loadPeople = () => {
		const found = tracked.match;
		if (!found || people !== undefined) return;
		client(found)
			.request("issues.assignees", { repo: found.repo })
			.then((result) => {
				people = result.users;
			}, tracked.fail);
	};

	return {
		get issue() {
			return issue;
		},
		get absence() {
			return tracked.absence;
		},
		get closed() {
			return closed;
		},
		get busy() {
			return tracked.busy;
		},
		get problem() {
			return tracked.problem;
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
		refresh: tracked.refresh,
		fail: tracked.fail,
		clearProblem: tracked.clearProblem,
		signIn: () => context.openSettings("connectors", tracked.match?.connector),
		dispose: tracked.dispose,
	};
};

export type Issue = ReturnType<typeof createIssue>;
