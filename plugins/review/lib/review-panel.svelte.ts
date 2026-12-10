import { YAA_SERVER } from "@yaa/contracts/agent-context";
import type { Annotation, FindingAxis } from "@yaa/contracts/annotations";
import { errorMessage } from "@yaa/contracts/errors";
import {
	gitIssuesProtocol,
	type IssueSummary,
	type IssueTrackerMatch,
} from "@yaa/contracts/issue-tracker";
import type { PluginProvider } from "@yaa/contracts/plugin-manifest";
import type { Disposable } from "@yaa/contracts/protocol";
import type {
	PublishPlan,
	PublishVerdict,
	ReviewReference,
	ReviewStart,
	ReviewView,
} from "@yaa/contracts/review";
import { publishBody, reviewReport } from "@yaa/contracts/review-report";
import type { EditorTarget } from "@yaa/contracts/worktree-files";
import type {
	PanelAgents,
	PanelContext,
	SessionNews,
} from "@yaa/plugin-api/ui";
import { coalesce, createStoredDraft } from "@yaa/ui";
import { onDestroy, tick } from "svelte";
import { SvelteSet } from "svelte/reactivity";
import {
	type ActiveChat,
	activeChatOf,
	type ModelChoice,
} from "./active-chat.ts";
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

// What the start card holds until Start review.
type StartForm = {
	facts: ReviewStart;
	references: ReviewReference[];
	// The references switched off.
	off: SvelteSet<number>;
	provider: string;
	// The active chat's agent and its models; a review with that agent can
	// pick one of them.
	chat: ActiveChat | undefined;
	model: string | undefined;
	skill: boolean;
	focus: string;
	secondOpinion: boolean;
};

type Publishing = {
	picked: SvelteSet<string>;
	verdict: PublishVerdict;
	body: string;
	// The body as the panel last drafted it from the plan: the body follows
	// the plan until the user changes it.
	drafted: string;
	plan: PublishPlan | undefined;
	posting: boolean;
	generating: boolean;
};

// Cached model lists per provider across start-card opens so picking an agent
// shows its models without waiting for a new probe every time.
const inspectedModels = new Map<string, ModelChoice | null>();

// Reads the worktree's active chat once.
const readActiveChat = (agents: PanelAgents): Promise<ActiveChat | undefined> =>
	new Promise((resolve, reject) => {
		let active: { id: string | undefined } | undefined;
		let news: readonly SessionNews[] | undefined;
		const watching: Disposable[] = [];
		const settle = () => {
			if (active === undefined || news === undefined) return;
			resolve(activeChatOf(news, active.id));
			queueMicrotask(() => {
				for (const one of watching) one.dispose();
			});
		};
		watching.push(
			agents.watchActive((id) => {
				active ??= { id };
				settle();
			}, reject),
			agents.subscribe((first) => {
				news ??= first;
				settle();
			}, reject),
		);
	});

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
	let editing = $state<string>();
	let editText = $state("");
	let deleting = $state<string>();
	let start = $state<StartForm>();
	let providers = $state.raw<readonly PluginProvider[]>([]);
	let loadingModels = $state(false);
	let modelRevision = $state(0);
	let trackerMatch = $state.raw<IssueTrackerMatch | undefined | null>(null);
	let trackerIssues = $state.raw<readonly IssueSummary[]>([]);
	let loadingIssues = $state(false);
	let publishing = $state<Publishing>();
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
		if (next !== null && had === null) start = undefined;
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
	let issuesWatch: Disposable | undefined;
	const trackerWatch = panel.connectors.watchIssueTracker(
		panel.project.id,
		(found) => {
			trackerMatch = found;
			issuesWatch?.dispose();
			issuesWatch = undefined;
			trackerIssues = [];
			if (!found) {
				loadingIssues = false;
				return;
			}
			loadingIssues = true;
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
						trackerIssues = snapshot.data.issues;
						loadingIssues = false;
					} else if (snapshot.status === "error") {
						loadingIssues = false;
					}
				},
			);
		},
	);
	onDestroy(() => {
		watching.dispose();
		issuesWatch?.dispose();
		trackerWatch.dispose();
	});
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
		if (selection.ask) void tick().then(() => replyField?.focus());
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
			start === undefined &&
			publishing === undefined &&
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
	const ask = async () => {
		const one = current;
		const text = reply.text.trim();
		if (one === undefined || text === "") return;
		await run(async () => {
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

	const loadModelsFor = (provider: string) => {
		if (provider === "") return;
		if (start?.chat?.provider === provider && start.chat.model !== undefined) {
			if (start.model === undefined) start.model = start.chat.model.value;
			return;
		}
		if (inspectedModels.has(provider)) {
			const cached = inspectedModels.get(provider);
			if (start?.provider === provider && cached) {
				start.model = cached.value;
			}
			return;
		}
		loadingModels = true;
		void panel.agents
			.inspect(provider)
			.then((report) => {
				const choice: ModelChoice | null =
					report.state === "connected" &&
					report.models.length > 0 &&
					report.modelConfigId !== undefined
						? {
								configId: report.modelConfigId,
								value: report.model ?? report.models[0]?.value ?? "",
								choices: report.models,
							}
						: null;
				inspectedModels.set(provider, choice);
				modelRevision += 1;
				if (start?.provider === provider && choice !== null) {
					start.model = choice.value;
				}
			})
			.catch(() => {
				inspectedModels.set(provider, null);
				modelRevision += 1;
			})
			.finally(() => {
				if (start?.provider === provider) loadingModels = false;
			});
	};
	const setStartProvider = (provider: string) => {
		if (start === undefined) return;
		start.provider = provider;
		start.model = undefined;
		loadModelsFor(provider);
	};
	// The start card, with what the app found.
	const openStart = (secondOpinion = false) =>
		run(async () => {
			const [facts, statuses, chat] = await Promise.all([
				panel.review.prepare(),
				Promise.all(
					providers.map(async ({ id, title }) => ({
						id,
						title,
						status: await panel.agents.status(id),
					})),
				),
				readActiveChat(panel.agents),
			]);
			// For a second opinion, prefer a ready agent different from the primary
			// review's agent; otherwise the active chat's agent, else the first ready.
			const active = secondOpinion
				? (
						statuses.find(
							({ title, status }) =>
								title !== review?.agent && status.state === "ready",
						) ??
						statuses.find(({ title }) => title !== review?.agent) ??
						statuses[0]
					)?.id
				: (
						statuses.find(({ id }) => id === chat?.provider) ??
						statuses.find(({ status }) => status.state === "ready") ??
						statuses.find(({ status }) => status.state !== "missing") ??
						statuses[0]
					)?.id;
			const provider = active ?? "";
			start = {
				facts,
				references: [...facts.references],
				off: new SvelteSet(),
				provider,
				chat,
				model: chat?.provider === provider ? chat.model?.value : undefined,
				skill: facts.skill,
				focus: "",
				secondOpinion,
			};
			loadModelsFor(provider);
		});
	// The models for the start card's chosen agent: from the active chat if it
	// matches, otherwise from the cached provider inspection.
	const modelChoice = (form: StartForm) => {
		void modelRevision;
		if (
			form.chat?.provider === form.provider &&
			form.chat.model !== undefined
		) {
			return form.chat.model;
		}
		return inspectedModels.get(form.provider) ?? undefined;
	};
	const modelConfig = (form: StartForm) => {
		const choice = modelChoice(form);
		return choice === undefined || form.model === undefined
			? undefined
			: { id: choice.configId, value: form.model };
	};
	const beginReview = () => {
		const form = start;
		if (form === undefined || form.provider === "") return;
		void run(async () => {
			if (form.secondOpinion) {
				await panel.review.secondOpinion({
					provider: form.provider,
					skill: form.skill,
					config: modelConfig(form),
				});
			} else {
				await panel.review.start({
					provider: form.provider,
					// Plain data: the request crosses to the plugin host.
					references: $state
						.snapshot(form.references)
						.filter((_, index) => !form.off.has(index)),
					focus: form.focus,
					skill: form.skill,
					config: modelConfig(form),
				});
			}
			start = undefined;
		});
	};
	const addReference = (reference: ReviewReference) => {
		if (start !== undefined) {
			start.references = [...start.references, reference];
			return;
		}
		void run(() => panel.review.addReference(reference));
	};

	// Publishing opens in place at the foot: the open and dismissed-for-now
	// ones, ticked where picked or suggested.
	const publishable = $derived(
		all.filter(
			(one) =>
				one.published === undefined &&
				one.author.kind !== "reviewer" &&
				(one.state === "open" ||
					one.state === "sent" ||
					one.state === "dismissed"),
		),
	);
	// Counts the plans asked for, so only the latest one's answer shows.
	let plans = 0;
	const replan = () => {
		const form = publishing;
		if (form === undefined) return;
		const asked = ++plans;
		panel.review.plan([...form.picked]).then((plan) => {
			if (publishing !== form || asked !== plans) return;
			form.plan = plan;
			const summaryOnly = plan.summary.flatMap(
				({ id }) => all.find((one) => one.id === id) ?? [],
			);
			if (review == null || form.body !== form.drafted) return;
			form.body = publishBody(review, summaryOnly);
			form.drafted = form.body;
		}, fail);
	};
	const openPublishing = () => {
		if (review?.request == null) {
			message = {
				text: "This branch has no change request to publish to",
				problem: true,
			};
			return;
		}
		publishing = {
			picked: new SvelteSet(
				publishable
					.filter((one) => one.pick !== "no" && one.state !== "dismissed")
					.map(({ id }) => id),
			),
			verdict: "comment",
			body: "",
			drafted: "",
			plan: undefined,
			posting: false,
			generating: false,
		};
		replan();
	};
	const generateSummary = () => {
		const form = publishing;
		if (form === undefined || form.generating) return;
		form.generating = true;
		void run(async () => {
			try {
				form.body = await panel.review.generateSummary([...form.picked]);
			} finally {
				form.generating = false;
			}
		});
	};
	const pick = (id: string) => {
		const form = publishing;
		if (form === undefined) return;
		if (!publishable.some((one) => one.id === id)) return;
		if (!form.picked.delete(id)) form.picked.add(id);
		replan();
	};
	const post = () => {
		const form = publishing;
		if (form === undefined || form.posting) return;
		form.posting = true;
		void run(async () => {
			try {
				const asked = review?.own ? "comment" : form.verdict;
				const { verdict } = await panel.review.publish(
					[...form.picked],
					asked,
					form.body,
				);
				publishing = undefined;
				if (verdict !== asked) {
					message = {
						text: "Posted as a comment: the host did not record the request for changes. It needs a tier that has it and the right to approve.",
						problem: false,
					};
				}
			} finally {
				form.posting = false;
			}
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

	const commands: Record<string, () => void> = {
		"review.fix": withCurrent((one) => void fix([one.id])),
		"review.sendAll": sendAll,
		"review.ask": () => void tick().then(() => replyField?.focus()),
		"review.dismiss": withCurrent(dismiss),
		"review.resolve": withCurrent((one) => void resolve(one)),
		"review.edit": withCurrent(edit),
		"review.apply": withCurrent((one) => void apply(one)),
		"review.publish": openPublishing,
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
				if (review === null) void openStart();
			});
		},
		"review.report": openReport,
	};
	for (const [command, handler] of Object.entries(commands)) {
		panel.commands.register(command, handler);
	}
	// Registered only while there is something to tick, save or back out of.
	$effect(() => {
		if (publishing === undefined) return;
		const registered = [
			panel.commands.register(
				"review.pick",
				withCurrent((one) => pick(one.id)),
			),
			panel.commands.register("review.generate", generateSummary),
		];
		return () => {
			for (const command of registered) command.dispose();
		};
	});
	$effect(() => {
		if (editing === undefined) return;
		const command = panel.commands.register("review.save", saveEdit);
		return () => command.dispose();
	});
	$effect(() => {
		if (
			editing === undefined &&
			deleting === undefined &&
			publishing === undefined &&
			start === undefined
		) {
			return;
		}
		const command = panel.commands.register("review.cancel", () => {
			if (editing !== undefined || deleting !== undefined) {
				editing = undefined;
				deleting = undefined;
			} else if (publishing !== undefined) publishing = undefined;
			else start = undefined;
			void tick().then(() => focusRow(selected));
		});
		return () => command.dispose();
	});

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
		ask: () => void ask(),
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
			return start;
		},
		// The models the start card offers, while its agent is the active
		// chat's.
		get models() {
			return start === undefined ? undefined : modelChoice(start);
		},
		get loadingModels() {
			return loadingModels;
		},
		setStartProvider,
		get trackerIssues() {
			return trackerIssues;
		},
		get loadingIssues() {
			return loadingIssues;
		},
		get hasIssueTracker() {
			return trackerMatch != null;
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
				if (start !== undefined) {
					start.facts = { ...start.facts, tools: "on" };
				}
			});
		},
		openAgentSettings: () => panel.openSettings("agents"),
		get providers() {
			return providers;
		},
		openStart: () => void openStart(false),
		openSecondOpinion: () => void openStart(true),
		closeStart() {
			start = undefined;
		},
		beginReview,
		addReference,
		rereview,
		rebase: () => void run(() => panel.review.rebase()),
		get publishing() {
			return publishing;
		},
		get publishable() {
			return publishable;
		},
		openPublishing,
		generateSummary,
		closePublishing() {
			publishing = undefined;
		},
		pick,
		post,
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
