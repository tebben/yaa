import { YAA_SERVER } from "@yaa/contracts/agent-context";
import type { Annotation, FindingAxis } from "@yaa/contracts/annotations";
import { errorMessage } from "@yaa/contracts/errors";
import type { PluginProvider } from "@yaa/contracts/plugin-manifest";
import type { ReviewView } from "@yaa/contracts/review";
import { reviewReport } from "@yaa/contracts/review-report";
import type { EditorTarget } from "@yaa/contracts/worktree-files";
import type { PanelContext } from "@yaa/plugin-api/ui";
import { coalesce, createStoredDraft, registerCommands } from "@yaa/ui";
import { editField, park } from "@yaa/ui/focus";
import { onDestroy, tick } from "svelte";
import { createPublishing } from "./publishing.svelte.ts";
import {
	applySuggestion,
	DEFAULT_FILTER,
	type Grouping,
	groupAnnotations,
	type ListAuthor,
	type ListFilter,
	type ListState,
	listState,
	nextUnread,
	shows,
} from "./review-list.ts";
import { createStartCard } from "./start-card.svelte.ts";
import { createTrackerIssues } from "./tracker-issues.svelte.ts";

// The review panel: the worktree's review and its annotations, the start
// card, and publishing (docs/spec/14-review.md). Call while the component
// sets up.
export const createReviewPanel = (panel: PanelContext) => {
	let review = $state.raw<ReviewView | null>();
	// Undefined until core has answered once.
	let annotations = $state.raw<readonly Annotation[]>();
	// A line under the list: what went wrong, or what the host did instead.
	let message = $state<{ text: string; problem: boolean }>();
	let busy = $state(false);
	let filter = $state.raw<ListFilter>(DEFAULT_FILTER);
	let grouping = $state<Grouping>("axis");
	let fileOrder = $state.raw<readonly string[]>([]);
	let selected = $state<string>();
	let replyField: HTMLTextAreaElement | undefined;
	let vim = false;
	panel.settings.watch((values) => {
		vim = values["keyboard.vim"] === true;
	});
	let editing = $state<string>();
	let editText = $state("");
	let deleting = $state<string>();
	let providers = $state.raw<readonly PluginProvider[]>([]);
	let filterOpen = $state(false);
	let moreOpen = $state(false);

	let failures = 0;
	const fail = (reason: unknown) => {
		failures++;
		message = { text: errorMessage(reason), problem: true };
	};
	// The reply to the selected annotation; each keeps its own over a reload.
	const reply = createStoredDraft(
		panel.storage,
		() => (selected === undefined ? undefined : `reply:${selected}`),
		fail,
	);
	const clearProblem = () => {
		if (message?.problem) message = undefined;
	};
	const run = async (task: () => Promise<unknown>) => {
		const revision = failures;
		if (message?.problem === false) message = undefined;
		busy = true;
		try {
			await task();
			if (revision === failures) clearProblem();
		} catch (error) {
			fail(error);
		} finally {
			busy = false;
		}
	};
	const card = createStartCard({
		panel,
		run,
		review: () => review,
		providers: () => providers,
	});
	const publishing = createPublishing({
		panel,
		run,
		review: () => review,
		all: () => all,
		fail,
		tell: (text, problem) => {
			message = { text, problem };
		},
	});
	const tracker = createTrackerIssues(panel);

	// One at a time, so an older answer never lands after a newer one.
	const readOrder = coalesce(async () => {
		const changes = await panel.git.branchChanges();
		fileOrder = changes.files.map(({ path }) => path);
	}, fail);
	// A command can run as the palette opens the panel, before either has
	// answered.
	const { promise: reviewRead, resolve: readReview } =
		Promise.withResolvers<void>();
	const { promise: annotationsRead, resolve: readAnnotations } =
		Promise.withResolvers<void>();
	const loaded = Promise.all([reviewRead, annotationsRead]);
	panel.review.watch((next) => {
		const had = review;
		review = next;
		if (next !== null && had === null) card.close();
		if (
			had !== undefined &&
			had?.summary === undefined &&
			next?.summary !== undefined
		) {
			panel.openDocument({
				target: { kind: "report" },
				keep: true,
				focus: false,
			});
		}
		readReview();
	}, fail);
	panel.annotations.watch((next) => {
		annotations = next;
		readAnnotations();
	}, fail);
	const watching = panel.files.watch(() => void readOrder());
	onDestroy(() => watching.dispose());
	void readOrder();
	void panel.agents.providers().then((found) => {
		providers = found;
	}, fail);
	// Reviewers' comments come in as the panel opens, and again once the
	// request has new commits; other changes to the review leave them be.
	const requestAt = $derived(
		review?.request == null
			? undefined
			: `${review.request.number}@${review.request.headSha}`,
	);
	$effect(() => {
		if (requestAt === undefined) return;
		panel.review.syncComments().catch(fail);
	});

	const all = $derived(annotations ?? []);
	const visible = $derived(all.filter((one) => shows(one, filter)));
	const groups = $derived(groupAnnotations(visible, grouping, fileOrder));
	const ordered = $derived(groups.flatMap(({ items }) => items));
	const current = $derived(all.find((one) => one.id === selected));
	const reviewChat = $derived(review?.chat);
	$effect(() => {
		if (reviewChat === undefined) return;
		const chat = reviewChat;
		const watching = panel.agents.subscribe((news) => {
			const event = news
				.find((one) => one.sessionId === chat)
				?.events.findLast(
					(event) =>
						event.type === "error" ||
						event.type === "queue.error" ||
						event.type === "prompt",
				);
			if (event?.type === "error" || event?.type === "queue.error")
				fail(event.message);
			else if (event?.type === "prompt") clearProblem();
		}, fail);
		return () => watching.dispose();
	});
	const openFindings = $derived(
		all.filter(
			(one) =>
				one.state === "open" &&
				one.published === undefined &&
				one.author.kind !== "reviewer",
		),
	);
	const openReviewerThreads = $derived(
		all.filter((one) => one.state === "open" && one.author.kind === "reviewer"),
	);

	// The diff an annotation is in, or its file: the branch's diff while there
	// is a review, the uncommitted one otherwise.
	const targetOf = (one: Annotation): EditorTarget | undefined => {
		const { anchor } = one;
		if (anchor.scope === "change") return undefined;
		if (review != null) {
			return { kind: "branch", path: anchor.path, base: review.base.commit };
		}
		if (anchor.scope === "lines" && anchor.source === "head") {
			return { kind: "diff", path: anchor.path, section: "staged" };
		}
		if (anchor.scope === "lines" && anchor.source === "index") {
			return { kind: "diff", path: anchor.path, section: "unstaged" };
		}
		return { kind: "file", path: anchor.path };
	};
	const show = (one: Annotation, enter: boolean) => {
		const target = targetOf(one);
		if (target === undefined) return;
		const { anchor } = one;
		const old = anchor.scope === "lines" && anchor.source !== "worktree";
		panel.openDocument({
			target,
			...(anchor.scope === "lines"
				? {
						at: {
							line: anchor.startLine,
							...(old ? { side: "old" as const } : {}),
						},
					}
				: {}),
			focus: enter,
		});
	};

	// Selecting one marks it read and shows it in the editor too.
	const select = (one: Annotation, reveal = true) => {
		if (selected !== one.id) {
			editing = undefined;
			deleting = undefined;
		}
		selected = one.id;
		if (one.unread) {
			panel.annotations.update(one.id, { read: true }).catch(fail);
		}
		if (reveal) {
			show(one, false);
			panel.annotations.select({ id: one.id, ask: false, reveal: true });
		}
	};
	panel.annotations.watchSelected((selection) => {
		if (selection === undefined) return;
		const one = all.find(({ id }) => id === selection.id);
		if (one === undefined) return;
		// The panel shows what is selected, whatever filter it had.
		if (!shows(one, filter)) filter = DEFAULT_FILTER;
		select(one, false);
		if (selection.ask) void tick().then(editReply);
	});

	// The rows, which the list keys move between.
	let list: HTMLElement | undefined;
	const rows = () => [
		...(list?.querySelectorAll<HTMLButtonElement>("button[data-annotation]") ??
			[]),
	];
	const focusRow = (id: string | undefined) =>
		rows()
			.find((row) => row.dataset["annotation"] === id)
			?.focus({ focusVisible: true });
	const jumpTo = (index: number): boolean => {
		const next = ordered[index];
		if (next === undefined) return false;
		select(next);
		void tick().then(() => focusRow(next.id));
		return true;
	};
	const step = (by: 1 | -1): boolean => {
		const at = ordered.findIndex(({ id }) => id === selected);
		if (at < 0) return false;
		const index = at + by;
		if (index < 0 || index >= ordered.length) return false;
		return jumpTo(index);
	};
	panel.list({
		next: () => step(1),
		previous: () => step(-1),
		first: () => (ordered.length > 0 ? jumpTo(0) : false),
		last: () => (ordered.length > 0 ? jumpTo(ordered.length - 1) : false),
		halfPage: (direction) => {
			const at = ordered.findIndex(({ id }) => id === selected);
			if (at < 0 || ordered.length === 0) return false;
			const next = Math.min(
				Math.max(at + direction * 5, 0),
				ordered.length - 1,
			);
			if (next === at) return false;
			return jumpTo(next);
		},
		enabled: () =>
			card.form === undefined &&
			publishing.form === undefined &&
			(document.activeElement?.hasAttribute("data-annotation") ?? false),
	});

	// A finding's or a note's context menu: it is selected as the menu opens.
	const menuOf = (one: Annotation) =>
		panel.contextMenu("review.annotation", {
			open: () => select(one, false),
			keys: () => ({
				"review.yours": one.author.kind === "you",
				"review.resolved": one.state === "resolved",
				"review.dismissed": one.state === "dismissed",
				"review.suggestion":
					one.anchor.scope === "lines" && one.finding?.suggestion !== undefined,
			}),
		});
	const withCurrent = (act: (one: Annotation) => void) => () => {
		if (current !== undefined) act(current);
	};
	const fix = (ids: readonly string[]) =>
		run(() =>
			review == null ? panel.annotations.send() : panel.review.fix(ids),
		);
	const editReply = () => {
		if (replyField !== undefined) editField(replyField);
	};
	// With the app's vim keys on, the reply is left parked once it is sent,
	// so the keys after it act on the list.
	const ask = () => {
		const one = current;
		const text = reply.text.trim();
		if (one === undefined || text === "") return;
		if (vim && replyField !== undefined) park(replyField);
		void run(async () => {
			if (one.author.kind === "reviewer") {
				await panel.review.replyToHost(one.id, text);
			} else if (review == null) {
				throw new Error("Start a review to ask its agent");
			} else {
				await panel.review.ask(one.id, text);
			}
			if (selected === one.id) reply.set("", true);
		});
	};
	const dismiss = (one: Annotation) => {
		if (one.author.kind === "you") {
			deleting = one.id;
			return;
		}
		void run(() =>
			panel.annotations.update(one.id, {
				state: one.state === "dismissed" ? "open" : "dismissed",
				...(reply.text.trim() === "" ? {} : { reason: reply.text.trim() }),
			}),
		);
	};
	const resolve = (one: Annotation) =>
		run(() =>
			panel.annotations.update(one.id, {
				state: one.state === "resolved" ? "open" : "resolved",
			}),
		);
	const apply = (one: Annotation) =>
		run(async () => {
			if (one.anchor.scope !== "lines") return;
			const file = await panel.files.read(one.anchor.path);
			if (file.kind !== "text") throw new Error("The file cannot be read");
			const changed = applySuggestion(file.text, one);
			if (changed === undefined) {
				throw new Error(
					"The suggested change no longer fits: its lines have changed",
				);
			}
			await panel.files.write(one.anchor.path, changed, file.version);
			await panel.annotations.update(one.id, { state: "resolved" });
		});
	const remove = (id: string) =>
		run(async () => {
			await panel.annotations.remove(id);
			deleting = undefined;
		});
	const edit = (one: Annotation) => {
		if (one.author.kind !== "you") return;
		editing = one.id;
		editText = one.text;
	};
	const saveEdit = () => {
		const id = editing;
		if (id === undefined || editText.trim() === "") return;
		void run(async () => {
			await panel.annotations.update(id, { text: editText });
			editing = undefined;
		});
	};

	const report = $derived(
		review == null ? undefined : reviewReport(review, all),
	);
	const copyReport = () => {
		if (report !== undefined) {
			panel.copy(report).catch(fail);
		}
	};

	const toggled = <T>(set: ReadonlySet<T>, value: T) => {
		const next = new Set(set);
		if (!next.delete(value)) next.add(value);
		return next;
	};

	const stepNew = (by: 1 | -1) => {
		const next = nextUnread(ordered, selected, by);
		if (next !== undefined) {
			select(next);
			void tick().then(() => focusRow(next.id));
		}
	};
	// Next and previous annotation, from anywhere, in the panel's order.
	const stepOpen = (by: 1 | -1) => {
		const open = ordered.filter(
			(one) => one.state === "open" || one.state === "sent",
		);
		const at = open.findIndex(({ id }) => id === selected);
		const next = open.at((at + by) % Math.max(open.length, 1));
		if (next !== undefined) select(next);
	};

	const sendAll = () =>
		void loaded.then(() => {
			if (openFindings.length > 0) {
				void fix(openFindings.map(({ id }) => id));
			}
		});
	const rereview = () => void run(() => panel.review.rereview());
	const openReport = () => {
		if (review != null) {
			panel.openDocument({
				target: { kind: "report" },
				keep: true,
				focus: true,
			});
		}
	};

	const toggleGrouping = () => {
		grouping = grouping === "axis" ? "file" : "axis";
	};

	registerCommands(panel.commands, {
		"review.fix": withCurrent((one) => void fix([one.id])),
		"review.sendAll": sendAll,
		"review.ask": () => void tick().then(editReply),
		"review.dismiss": withCurrent(dismiss),
		"review.resolve": withCurrent((one) => void resolve(one)),
		"review.edit": withCurrent(edit),
		"review.apply": withCurrent((one) => void apply(one)),
		"review.publish": publishing.open,
		"review.rereview": rereview,
		"review.group": toggleGrouping,
		"review.filter": () => {
			filterOpen = true;
		},
		"review.nextNew": () => stepNew(1),
		"review.previousNew": () => stepNew(-1),
		"review.next": () => stepOpen(1),
		"review.previous": () => stepOpen(-1),
		// With a review there already, the panel coming into view shows it;
		// Start again is in the foot's menu.
		"review.start": () => {
			void loaded.then(() => {
				if (review === null) void card.open(false);
			});
		},
		"review.report": openReport,
	});
	// Registered only while there is something to tick, save or back out of.
	registerCommands(
		panel.commands,
		{
			"review.pick": withCurrent((one) => publishing.pick(one.id)),
			"review.generate": publishing.generateSummary,
		},
		() => publishing.form !== undefined,
	);
	registerCommands(
		panel.commands,
		{ "review.save": saveEdit },
		() => editing !== undefined,
	);
	registerCommands(
		panel.commands,
		{
			"review.cancel": () => {
				if (editing !== undefined || deleting !== undefined) {
					editing = undefined;
					deleting = undefined;
				} else if (publishing.form !== undefined) publishing.close();
				else card.close();
				void tick().then(() => focusRow(selected));
			},
		},
		() =>
			editing !== undefined ||
			deleting !== undefined ||
			publishing.form !== undefined ||
			card.form !== undefined,
	);

	return {
		menuOf,
		get loaded() {
			return annotations !== undefined && review !== undefined;
		},
		get review() {
			return review ?? null;
		},
		get groups() {
			return groups;
		},
		get count() {
			return all.length;
		},
		get selected() {
			return selected;
		},
		get message() {
			return message;
		},
		dismissMessage() {
			message = undefined;
		},
		cancelQueued: (id: string) => void run(() => panel.review.cancelQueued(id)),
		get busy() {
			return busy;
		},
		get filter() {
			return filter;
		},
		countState: (state: ListState) =>
			all.filter((one) => listState(one) === state).length,
		countAxis: (axis: FindingAxis) =>
			all.filter((one) => one.finding?.axis === axis).length,
		countAuthor: (author: ListAuthor) =>
			all.filter((one) => one.author.kind === author).length,
		toggleState(state: ListState) {
			filter = { ...filter, states: toggled(filter.states, state) };
		},
		toggleAxis(axis: FindingAxis) {
			filter = { ...filter, axes: toggled(filter.axes, axis) };
		},
		toggleAuthor(author: ListAuthor) {
			filter = { ...filter, authors: toggled(filter.authors, author) };
		},
		get filterOpen() {
			return filterOpen;
		},
		set filterOpen(open: boolean) {
			filterOpen = open;
		},
		get moreOpen() {
			return moreOpen;
		},
		set moreOpen(open: boolean) {
			moreOpen = open;
		},
		get grouping() {
			return grouping;
		},
		toggleGrouping,
		get openFindings() {
			return openFindings.length;
		},
		get openReviewerThreads() {
			return openReviewerThreads.length;
		},
		isQueued: (id: string) => review?.queued.includes(id) ?? false,
		keysFor: panel.commands.keysFor,
		attachList(element: HTMLElement) {
			list = element;
			return () => {
				list = undefined;
			};
		},
		attachReply(element: HTMLTextAreaElement) {
			replyField = element;
			return () => {
				replyField = undefined;
			};
		},
		select,
		open: (one: Annotation, enter: boolean) => {
			select(one, false);
			show(one, enter);
			panel.annotations.select({ id: one.id, ask: false, reveal: true });
		},
		get reply() {
			return reply.text;
		},
		set reply(text: string) {
			reply.set(text);
		},
		ask,
		fix: (one: Annotation) => void fix([one.id]),
		sendAll,
		dismiss,
		resolve: (one: Annotation) => void resolve(one),
		apply: (one: Annotation) => void apply(one),
		copy: (one: Annotation) => {
			panel.copy(one.text).catch(fail);
		},
		togglePick: (one: Annotation) =>
			void run(() =>
				panel.annotations.update(one.id, { pick: one.pick !== "yes" }),
			),
		get editing() {
			return editing;
		},
		get editText() {
			return editText;
		},
		set editText(text: string) {
			editText = text;
		},
		edit,
		saveEdit,
		cancelEdit() {
			editing = undefined;
		},
		get deleting() {
			return deleting;
		},
		remove: (id: string) => void remove(id),
		cancelDelete() {
			deleting = undefined;
		},
		get start() {
			return card.form;
		},
		// The models the start card offers for its agent.
		get models() {
			return card.models;
		},
		get loadingModels() {
			return card.loadingModels;
		},
		setStartProvider: card.setProvider,
		get trackerIssues() {
			return tracker.issues;
		},
		get loadingIssues() {
			return tracker.loading;
		},
		get hasIssueTracker() {
			return tracker.hasTracker;
		},
		get mustCount() {
			return all.filter(
				(one) =>
					one.finding?.weight === "must" &&
					(one.state === "open" || one.state === "sent"),
			).length;
		},
		get couldCount() {
			return all.filter(
				(one) =>
					one.finding?.weight === "could" &&
					(one.state === "open" || one.state === "sent"),
			).length;
		},
		get resolvedCount() {
			return all.filter((one) => one.state === "resolved").length;
		},
		// Switches the `yaa` server on for the worktree, so the agent gets the
		// review tools.
		switchToolsOn() {
			void run(async () => {
				await panel.agentContext.set({
					layer: "worktree",
					kind: "mcpServers",
					name: YAA_SERVER,
					enabled: true,
				});
				card.toolsOn();
			});
		},
		openAgentSettings: () => panel.openSettings("agents"),
		get providers() {
			return providers;
		},
		openStart: () => void card.open(false),
		openSecondOpinion: () => void card.open(true),
		closeStart: card.close,
		beginReview: card.begin,
		addReference: card.addReference,
		rereview,
		rebase: () => void run(() => panel.review.rebase()),
		get publishing() {
			return publishing.form;
		},
		get publishable() {
			return publishing.publishable;
		},
		openPublishing: publishing.open,
		generateSummary: publishing.generateSummary,
		closePublishing: publishing.close,
		pick: publishing.pick,
		post: publishing.post,
		openReport,
		copyReport,
		openBranchFile(path: string) {
			if (review == null) return;
			panel.openDocument({
				target: { kind: "branch", path, base: review.base.commit },
				keep: false,
				focus: true,
			});
		},
		draftReplies: (ids: readonly string[]) =>
			void run(() => panel.review.draftReplies(ids)),
		draftAllReviewerThreads: () => {
			if (openReviewerThreads.length > 0) {
				void run(() =>
					panel.review.draftReplies(openReviewerThreads.map(({ id }) => id)),
				);
			}
		},
		approveDraft(one: Annotation) {
			if (one.draft === undefined) return;
			if (one.draft.kind === "reply") {
				const text = one.draft.text;
				void run(() => panel.review.replyToHost(one.id, text));
			} else {
				void fix([one.id]);
			}
		},
		editDraft(one: Annotation) {
			const draft = one.draft;
			if (draft === undefined) return;
			select(one, false);
			// After the selection's own reply is read, so this one replaces it.
			void tick().then(() => {
				reply.set(draft.text);
				replyField?.focus();
			});
		},
		discardDraft: (one: Annotation) =>
			void run(() => panel.review.clearDraft(one.id)),
		openChat: () => {
			if (review == null) return;
			panel.agents.activate(review.chat).catch(fail);
			panel.showPanel("chat");
		},
	};
};

export type ReviewPanelController = ReturnType<typeof createReviewPanel>;
