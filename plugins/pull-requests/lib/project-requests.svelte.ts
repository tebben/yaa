import {
	checksShort,
	checksTone,
	localBranch,
	reviewAnswer,
} from "@yaa/contracts/change-requests";
import type { ChangeRequest } from "@yaa/contracts/source-control";
import type {
	ProjectPanelContext,
	ProjectSnapshot,
	RequestsNews,
} from "@yaa/plugin-api/ui";
import { matchesRequest } from "../requests.ts";
import type { Absence } from "./request-source.svelte.ts";

const FILTER_KEYS = ["open", "draft", "closed"] as const;

export type RequestFilter = (typeof FILTER_KEYS)[number];

const FILTERS: Record<RequestFilter, (request: ChangeRequest) => boolean> = {
	open: ({ state }) => state === "open",
	draft: ({ state }) => state === "draft",
	closed: ({ state }) => state === "merged" || state === "closed",
};

// The project's change requests with what to do about each: open the
// worktree it has, or check its branch out into a new one.
export const createProjectRequests = (panel: ProjectPanelContext) => {
	let news = $state.raw<RequestsNews>();
	let snapshot = $state.raw<ProjectSnapshot>();
	let filter = $state<RequestFilter>("open");
	let query = $state("");
	let problem = $state<string>();

	const watching = panel.connectors.watchRequests(panel.project.id, (next) => {
		news = next;
	});
	panel.project.watch((next) => {
		snapshot = next;
	});

	const requests = $derived(news?.snapshot.data?.requests ?? []);
	// The listed worktree on the request's branch, the main checkout
	// included; core finds one yaa does not list as the request opens.
	const worktreeOf = (request: ChangeRequest) =>
		snapshot?.project.worktrees.find(
			({ branch }) => branch === localBranch(request),
		);
	const rows = $derived(
		requests
			.filter(
				(request) => FILTERS[filter](request) && matchesRequest(request, query),
			)
			.sort((a, b) => b.updatedAt - a.updatedAt)
			.map((request) => ({
				request,
				worktree: worktreeOf(request),
				review: reviewAnswer(request),
				checks: checksTone(request.checks),
				short: checksShort(request.checks),
			})),
	);
	const count = (of: RequestFilter) =>
		requests.filter((request) => FILTERS[of](request)).length;

	const absence = $derived.by((): Absence | undefined => {
		if (news === undefined) return { kind: "loading" };
		if (news.match === undefined) return { kind: "no-remote" };
		const { snapshot: cached } = news;
		if (cached.data !== undefined) return undefined;
		if (cached.status === "error") {
			return cached.errorKind === "auth"
				? { kind: "signed-out", connector: news.match.connector }
				: { kind: "failed", problem: cached.error ?? "Failed" };
		}
		return { kind: "loading" };
	});

	type Row = (typeof rows)[number];
	// Opens the request's worktree: the listed one on its branch, or the one
	// core finds or makes. Then runs `command` there.
	const open = ({ request, worktree }: Row, command?: string) => {
		if (worktree === undefined) {
			panel.project.openWorktreeForRef(
				localBranch(request),
				request.fetchRef,
				command,
			);
		} else {
			panel.project.openWorktree(worktree.id, command);
		}
	};
	// The worktree's review panel, with the start card while it has no review
	// (docs/spec/14-review.md).
	const review = (row: Row) => open(row, "review.start");
	panel.commands.register("pull-requests.list.review", () => {
		const numberText =
			document.activeElement instanceof HTMLElement
				? document.activeElement.closest<HTMLElement>("[data-request-number]")
						?.dataset["requestNumber"]
				: undefined;
		const row =
			numberText === undefined
				? undefined
				: rows.find(({ request }) => String(request.number) === numberText);
		if (row !== undefined) review(row);
	});
	// The row a context menu opened on, which its commands act on.
	let menuNumber: number | undefined;
	const rowMenu = panel.contextMenu("pull-requests.row", {
		open(event) {
			const text =
				event.target instanceof Element
					? event.target.closest<HTMLElement>("[data-request-number]")?.dataset[
							"requestNumber"
						]
					: undefined;
			menuNumber = text === undefined ? undefined : Number(text);
		},
		close() {
			menuNumber = undefined;
		},
	});
	panel.commands.register("pull-requests.list.runWorkflow", () => {
		if (menuNumber === undefined) return;
		panel.workflows.start(panel.project.id, {
			kind: "change",
			number: menuNumber,
		});
	});
	panel.commands.register("pull-requests.list.refresh", () => {
		watching.refresh().catch((reason: unknown) => {
			problem = reason instanceof Error ? reason.message : String(reason);
		});
	});

	return {
		get filter() {
			return filter;
		},
		setFilter(next: string) {
			filter = FILTER_KEYS.find((key) => key === next) ?? filter;
		},
		get query() {
			return query;
		},
		set query(text: string) {
			query = text;
		},
		get rows() {
			return rows;
		},
		get absence() {
			return absence;
		},
		get problem() {
			return problem;
		},
		get terms() {
			return (
				news?.match?.terms ?? {
					singular: "pull request",
					plural: "pull requests",
					short: "PR",
				}
			);
		},
		count,
		// A row's context menu: Run a workflow….
		rowMenu,
		act: (row: Row) => open(row),
		review,
		signIn: () => panel.openSettings("connectors"),
	};
};
