import { errorMessage } from "@yaa/contracts/errors";
import type { LogCommit, LogScope } from "@yaa/contracts/git";
import type { GitChange } from "@yaa/contracts/worktree-files";
import type { CheckoutContext } from "@yaa/plugin-api/ui";
import { onDestroy } from "svelte";
import { coalesce } from "./coalesce.ts";
import { createCommitDetails } from "./commit-details.svelte.ts";
import { commitPage } from "./commit-text.ts";
import { laneCount, layoutGraph } from "./graph-lanes.ts";
import { createHoverCard } from "./hover-card.svelte.ts";
import { createRepo } from "./repo.svelte.ts";

const PAGE = 200;
// The row of the uncommitted changes, which has no commit.
export const WORK = "";

export type GraphEntry = {
	hash: string;
	// Undefined for the uncommitted changes.
	commit: LogCommit | undefined;
};

export const createGraphPanel = (
	panel: CheckoutContext,
	defaultScope: LogScope = "branch",
) => {
	// Undefined until core has answered once.
	let commits = $state.raw<readonly LogCommit[]>();
	let changes = $state.raw<readonly GitChange[]>([]);
	let more = $state(false);
	let scope = $state<LogScope>(defaultScope);
	let limit = PAGE;
	let unfolded = $state<string>();
	let problem = $state<string>();
	// The time ages are counted from.
	let now = $state(Date.now());
	const clock = setInterval(() => {
		now = Date.now();
	}, 60_000);
	onDestroy(() => clearInterval(clock));
	const fail = (reason: unknown) => {
		problem = errorMessage(reason);
	};
	const details = createCommitDetails(panel, fail);
	const card = createHoverCard(details.load);

	const refresh = coalesce(async () => {
		const unwatched = await watching.started().then(
			() => undefined,
			(error: unknown) => `Not updating on changes: ${errorMessage(error)}`,
		);
		const [log, found, state] = await Promise.all([
			panel.git.log(scope, limit),
			panel.git.changes(),
			panel.git.state(),
		]);
		commits = log.commits;
		more = log.more;
		changes = found;
		repo.read(state);
		now = Date.now();
		problem = unwatched;
		details.forget(
			[unfolded, card.shown?.hash].flatMap((hash) =>
				hash === undefined || hash === WORK ? [] : [hash],
			),
		);
	}, fail);
	const repo = createRepo(panel, refresh);
	const watching = panel.files.watch(() => void refresh());
	void panel.storage.get("graphScope").then((stored) => {
		if (stored === "all" || stored === "branch") scope = stored;
		return refresh();
	}, fail);

	const head = $derived(commits?.find((commit) => commit.head)?.hash);
	const entries = $derived<readonly GraphEntry[]>([
		...(changes.length > 0 && head !== undefined
			? [{ hash: WORK, commit: undefined }]
			: []),
		...(commits ?? []).map((commit) => ({ hash: commit.hash, commit })),
	]);
	const rows = $derived(
		layoutGraph(
			entries.map(({ commit }) =>
				commit === undefined
					? { hash: WORK, parents: head ? [head] : [], dashed: true }
					: { ...commit, dashed: commit.place === "remote" },
			),
		),
	);
	const lanes = $derived(laneCount(rows));

	const toggle = (hash: string) => {
		card.close();
		unfolded = unfolded === hash ? undefined : hash;
		if (unfolded !== undefined && unfolded !== WORK) details.load(unfolded);
	};
	const page = (hash: string) => {
		const found = details.get(hash);
		return found?.pushed && found.remoteUrl !== null
			? commitPage(found.remoteUrl, hash)
			: undefined;
	};
	const copy = (hash: string) => {
		navigator.clipboard.writeText(hash).catch(fail);
	};
	const toggleScope = () => {
		scope = scope === "all" ? "branch" : "all";
		limit = PAGE;
		panel.storage.set("graphScope", scope).catch(fail);
		void refresh();
	};

	// The commits' and unfolded files' rows, which the list keys move between.
	let list: HTMLElement | undefined;
	const buttons = () => [
		...(list?.querySelectorAll<HTMLButtonElement>("button[data-row]") ?? []),
	];
	const focused = () =>
		buttons().findIndex((button) => button === document.activeElement);
	const focusRow = (index: number) =>
		buttons()[Math.min(Math.max(index, 0), buttons().length - 1)]?.focus({
			focusVisible: true,
		});
	panel.list({
		next: () => focusRow(focused() + 1),
		previous: () => focusRow(focused() - 1),
	});
	// The commit whose row has focus.
	const current = () => buttons()[focused()]?.dataset["commit"];

	const commands: Record<string, () => void> = {
		"git.graph.info": () => {
			const hash = current();
			const row = buttons()[focused()];
			if (hash === undefined || row === undefined) return;
			if (card.shown?.hash === hash) card.close();
			else card.open(hash, row);
		},
		"git.graph.copy": () => {
			const hash = current();
			if (hash !== undefined) copy(hash);
		},
		"git.graph.open": () => {
			const hash = current();
			if (hash === undefined) return;
			// A link opens in the browser; the details come with the first look.
			const found = page(hash);
			if (found) window.open(found.url);
			else if (details.get(hash) === undefined) details.load(hash);
		},
		"git.graph.scope": toggleScope,
		"git.graph.fetch": () => void repo.run({ kind: "fetch" }),
	};
	for (const [command, run] of Object.entries(commands)) {
		panel.commands.register(command, run);
	}
	const carded = $derived(card.shown !== undefined);
	$effect(() => {
		if (!carded) return;
		const cancel = panel.commands.register("git.graph.cancel", card.close);
		return () => cancel.dispose();
	});

	return {
		repo,
		card,
		details,
		page,
		copy,
		toggle,
		toggleScope,
		openDocument: panel.openDocument,
		keysFor: panel.commands.keysFor,
		attachList: (element: HTMLElement) => {
			list = element;
			return () => {
				list = undefined;
			};
		},
		get loaded() {
			return commits !== undefined;
		},
		get entries() {
			return entries;
		},
		get rows() {
			return rows;
		},
		get lanes() {
			return lanes;
		},
		get changes() {
			return changes;
		},
		get unfolded() {
			return unfolded;
		},
		get scope() {
			return scope;
		},
		get now() {
			return now;
		},
		get more() {
			return more;
		},
		showMore() {
			limit += PAGE;
			void refresh();
		},
		get problem() {
			return problem ?? repo.problem;
		},
	};
};

export type GraphPanelController = ReturnType<typeof createGraphPanel>;
