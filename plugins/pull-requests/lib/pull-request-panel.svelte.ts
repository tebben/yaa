import {
	type Annotation,
	isOpen as stillOpen,
} from "@yaa/contracts/annotations";
import { branchStage } from "@yaa/contracts/branch-stage";
import {
	fixRequest,
	logEnd,
	mergeBlocker,
} from "@yaa/contracts/change-requests";
import { errorMessage } from "@yaa/contracts/errors";
import type { GitTask, RepoState } from "@yaa/contracts/git";
import type { ReviewView } from "@yaa/contracts/review";
import {
	type CheckJob,
	type MergeMethod,
	mergeMethod as mergeMethodSchema,
	sourceControlProtocol,
} from "@yaa/contracts/source-control";
import type { PanelContext } from "@yaa/plugin-api/ui";
import { createStoredDraft, registerCommands } from "@yaa/ui";
import { onDestroy } from "svelte";
import type { Attachment } from "svelte/attachments";
import { SvelteMap } from "svelte/reactivity";
import { prefill, withIssue } from "../prefill.ts";
import { requestSummary } from "../requests.ts";
import { createRequestSource } from "./request-source.svelte.ts";

export const MERGE_METHODS: readonly { value: MergeMethod; label: string }[] = [
	{ value: "merge", label: "Merge commit" },
	{ value: "squash", label: "Squash and merge" },
	{ value: "rebase", label: "Rebase and merge" },
];

export const methodLabel = (method: MergeMethod) =>
	MERGE_METHODS.find(({ value }) => value === method)?.label ?? method;

// The lines of a log a failed job's card shows.
const TAIL_LINES = 4;

const files = (count: number) => (count === 1 ? "1 file" : `${count} files`);
const commitCount = (count: number) =>
	count === 1 ? "1 commit" : `${count} commits`;

// The worktree's request: creating it, how it stands, and what can be done
// about it (docs/spec/06-git-review-pr.md).
export const createPullRequestPanel = (panel: PanelContext) => {
	const source = createRequestSource(panel);

	// What the branch's commits suggest, shown until the user writes their own.
	let suggested = $state.raw({ title: "", description: "" });
	let target = $state(panel.project.defaultBranch);
	// The branches a request can go into.
	let targets = $state.raw<readonly string[]>([]);
	let draft = $state(false);
	let subjects = $state.raw<readonly string[]>([]);
	// How many commits a push would send; null while the branch has no upstream.
	let unpushed = $state.raw<number | null>();
	// Where the branch stands, and how many files have uncommitted changes.
	let repo = $state.raw<RepoState>();
	let uncommitted = $state.raw<number>();
	let generating = $state(false);
	let busy = $state(false);
	let confirming = $state(false);
	let method = $state<MergeMethod>("merge");
	let problem = $state<string>();
	let problemFromGit = $state(false);
	// The push of a create under way, with the end of git's and its hooks'
	// output, and whether the last one failed, so the panel offers a terminal:
	// git run by yaa cannot ask for a password.
	let pushing = $state.raw<GitTask | null>(null);
	let pushFailed = $state(false);
	let sent = $state<string>();
	let chat: string | undefined;
	// The title's input, which `pull-requests.request.compose` puts focus in.
	let titleBox: HTMLElement | undefined;
	let configRead = false;
	let targetDirty = false;
	let gitRevision = 0;
	let targetTimer: ReturnType<typeof setTimeout> | undefined;

	const fail = (reason: unknown) => {
		problem = errorMessage(reason);
		problemFromGit = false;
	};
	const failGit = (reason: unknown) => {
		problem = errorMessage(reason);
		problemFromGit = true;
	};
	// The title and description the user wrote or generated, which a reload
	// keeps; while both are empty the form shows the suggested ones.
	const titleDraft = createStoredDraft(panel.storage, () => "title", fail);
	const descriptionDraft = createStoredDraft(
		panel.storage,
		() => "description",
		fail,
	);
	const drafted = () => titleDraft.text !== "" || descriptionDraft.text !== "";
	const title = () => (drafted() ? titleDraft.text : suggested.title);
	const description = () =>
		drafted() ? descriptionDraft.text : suggested.description;
	// Writing either field takes the other's shown text as the user's too.
	const write = (next: { title: string; description: string }, now = false) => {
		titleDraft.set(next.title, now);
		descriptionDraft.set(next.description, now);
	};
	panel.agents.watchActive((sessionId) => {
		chat = sessionId;
	}, fail);

	// The branch's review, so the request is made after it
	// (docs/spec/14-review.md).
	let review = $state.raw<ReviewView | null>(null);
	let annotations = $state.raw<readonly Annotation[]>([]);
	panel.review.watch((next) => {
		review = next;
	}, fail);
	panel.annotations.watch((next) => {
		annotations = next;
	}, fail);
	const reviewed = $derived(
		review === null
			? null
			: {
					verdict: review.summary?.verdict,
					must: annotations.filter(
						(one) => stillOpen(one) && one.finding?.weight === "must",
					).length,
				},
	);
	const reviewBranch = () => panel.commands.run("review.start");
	const showReview = () => panel.showPanel("review");

	const calls = () => {
		const { match } = source;
		if (match === undefined)
			throw new Error("No connector serves this repository");
		return {
			match,
			client: panel.connectors.client(match.connector, sourceControlProtocol),
		};
	};

	// Reads where the branch stands and how many files have changes, and
	// without a request the branch's commits against `target`. Runs again when
	// files, git refs or network tasks finish, without overwriting a title or
	// description the user already edited.
	const readGit = async () => {
		const call = ++gitRevision;
		const against = target.trim();
		const composing = source.request === null;
		void watching.started().catch(() => undefined);
		const [stateResult, changesResult, listedResult] = await Promise.allSettled(
			[
				panel.git.state(),
				panel.git.changes(),
				!composing || against === ""
					? Promise.resolve<string[]>([])
					: panel.git.branchSubjects(against),
			],
		);
		if (call !== gitRevision) return;
		if (stateResult.status === "fulfilled") {
			repo = stateResult.value;
			const { upstream } = stateResult.value;
			unpushed = upstream === null ? null : upstream.ahead;
		} else {
			failGit(stateResult.reason);
		}
		if (changesResult.status === "fulfilled") {
			uncommitted = changesResult.value.length;
		}
		if (!composing) {
			if (stateResult.status === "fulfilled" && problemFromGit) {
				problem = undefined;
				problemFromGit = false;
			}
			return;
		}
		if (listedResult.status === "fulfilled") {
			const listed = listedResult.value;
			subjects = listed;
			suggested = withIssue(
				prefill(listed, panel.worktree.branch),
				panel.worktree.issue?.key,
			);
			if (stateResult.status === "fulfilled" && problemFromGit) {
				problem = undefined;
				problemFromGit = false;
			}
		} else {
			subjects = [];
			failGit(listedResult.reason);
		}
	};
	const watching = panel.files.watch(() => void readGit());
	panel.git.watchTask((task) => {
		pushing = busy && task?.kind === "push" ? task : null;
		if (task === null) void readGit();
	});
	void readGit();
	onDestroy(() => {
		clearTimeout(targetTimer);
		watching.dispose();
	});

	// Reads what the form starts with: the project's target branch and merge
	// method, then the branch's commits and whether it is published.
	const readForm = async () => {
		const config = await panel.connectors.projectConfig(panel.project.id);
		const configured = config.config["targetBranch"];
		if (!targetDirty && typeof configured === "string" && configured !== "") {
			target = configured;
		}
		const chosen = mergeMethodSchema.safeParse(config.config["mergeMethod"]);
		if (chosen.success) method = chosen.data;
		const [{ remote }] = await Promise.all([panel.git.branches(), readGit()]);
		// The remote's branches by their own name, `origin/main` as `main`.
		targets = [
			...new Set(
				remote
					.map((name) => name.slice(name.indexOf("/") + 1))
					.filter((name) => name !== panel.worktree.branch),
			),
		];
	};
	$effect(() => {
		if (configRead || source.request !== null) return;
		configRead = true;
		readForm().catch(fail);
	});
	// The merge method is read once, for a request that exists already.
	let methodRead = false;
	$effect(() => {
		if (methodRead || !source.request) return;
		methodRead = true;
		panel.connectors.projectConfig(panel.project.id).then((config) => {
			const chosen = mergeMethodSchema.safeParse(config.config["mergeMethod"]);
			if (chosen.success) method = chosen.data;
		}, fail);
	});

	const act = async (task: () => Promise<void>) => {
		if (busy) return;
		busy = true;
		problem = undefined;
		problemFromGit = false;
		pushFailed = false;
		try {
			await task();
		} catch (error) {
			fail(error);
		} finally {
			busy = false;
		}
	};

	const generate = async () => {
		if (generating || subjects.length === 0) return;
		generating = true;
		problem = undefined;
		problemFromGit = false;
		try {
			// What the user typed or kept from an earlier result; not the prefill.
			const hint = drafted() ? `${title()}\n\n${description()}`.trim() : "";
			write(
				withIssue(
					await panel.git.generateRequest(target.trim(), hint),
					panel.worktree.issue?.key,
				),
				true,
			);
		} catch (error) {
			fail(error);
		} finally {
			generating = false;
		}
	};

	const create = () =>
		act(async () => {
			const { match, client } = calls();
			if (title().trim() === "") throw new Error("Write a title first");
			const state = await panel.git.state();
			unpushed = state.upstream === null ? null : state.upstream.ahead;
			if (unpushed === null || unpushed > 0) {
				try {
					await panel.git.run({ kind: "push", force: false });
				} catch (error) {
					pushFailed = true;
					throw error;
				}
				const pushed = await panel.git.state();
				unpushed = pushed.upstream === null ? null : pushed.upstream.ahead;
			}
			await client.request("sc.createRequest", {
				repo: match.repo,
				title: title().trim(),
				description: description(),
				sourceBranch: panel.worktree.branch,
				targetBranch: target.trim(),
				draft,
			});
			write({ title: "", description: "" }, true);
			await source.changed();
		});

	const markReady = () =>
		act(async () => {
			const { match, client } = calls();
			const { request } = source;
			if (!request) return;
			await client.request("sc.markReady", {
				repo: match.repo,
				number: request.number,
			});
			await source.changed();
		});

	const merge = () =>
		act(async () => {
			const { match, client } = calls();
			const { request } = source;
			if (!request) return;
			await client.request("sc.mergeRequest", {
				repo: match.repo,
				number: request.number,
				method,
				headSha: request.headSha,
			});
			confirming = false;
			await source.changed();
		});

	// What the button at the foot does, by how the request stands.
	const primary = $derived.by(() => {
		const { request } = source;
		const { singular } = source.terms;
		if (request === undefined) return undefined;
		if (request === null) {
			return {
				kind: "create",
				label:
					unpushed === null
						? `Publish and create ${singular}`
						: `Create ${singular}`,
				blocked: problemFromGit
					? ""
					: subjects.length === 0
						? "The branch has no commits yet"
						: undefined,
			} as const;
		}
		if (request.state === "merged") {
			return {
				kind: "finish",
				label: "Archive or delete",
				blocked: undefined,
			} as const;
		}
		if (request.state === "closed") return undefined;
		if (request.state === "draft") {
			return {
				kind: "ready",
				label: "Mark ready for review",
				blocked: undefined,
			} as const;
		}
		return {
			kind: "merge",
			label: methodLabel(method),
			blocked: mergeBlocker(request),
		} as const;
	});

	// Where the branch stands, the stage the git panel shows, for what comes
	// before the request's own step.
	const stage = $derived.by(() => {
		const { request } = source;
		if (repo === undefined || uncommitted === undefined) return undefined;
		if (request === undefined) return undefined;
		return branchStage({
			state: repo,
			changes: uncommitted,
			request:
				request === null
					? null
					: { number: request.number, state: request.state },
		});
	});
	// Work that comes before the request's own step, offered on one line
	// above it: files to commit, or commits to push or pull.
	const lead = $derived.by(() => {
		if (stage === undefined) return undefined;
		if (stage.next === "commit" && (uncommitted ?? 0) > 0) {
			return { kind: "commit", sync: undefined } as const;
		}
		if (stage.next === "sync" && stage.sync !== undefined) {
			return { kind: "sync", sync: stage.sync } as const;
		}
		return undefined;
	});
	// What the request lacks of the branch, on the lead's line.
	const lacking = $derived.by(() => {
		if (lead === undefined) return undefined;
		const parts = [
			(uncommitted ?? 0) > 0 ? `${files(uncommitted ?? 0)} not committed` : "",
			(unpushed ?? 0) > 0 ? `${commitCount(unpushed ?? 0)} not pushed` : "",
		].filter((part) => part !== "");
		if (parts.length === 0) return undefined;
		const { request } = source;
		return request
			? `#${request.number} lacks ${parts.join(", ")}`
			: `${parts.join(", ")} stay out`;
	});
	// Nothing to request: no request, and the branch has no commits of its
	// own, or is the default branch. The panel folds to its header then.
	const nothingToRequest = $derived(
		source.request === null &&
			repo !== undefined &&
			(repo.base === null || repo.base.ahead === 0),
	);
	$effect(() => {
		panel.setFolded(nothingToRequest);
		panel.setSummary(
			requestSummary(source.request, nothingToRequest, source.terms.singular),
		);
	});
	const runLead = () => {
		const step = lead;
		if (step === undefined) return;
		if (step.kind === "commit") {
			panel.commands.run("git.compose");
			return;
		}
		void act(async () => {
			try {
				for (const run of step.sync.runs) {
					if ((await panel.git.run(run)).conflicts) return;
				}
			} catch (error) {
				pushFailed = true;
				throw error;
			}
		});
	};

	const submit = () => {
		const action = primary;
		if (action === undefined || action.blocked !== undefined) return;
		if (action.kind === "create") void create();
		else if (action.kind === "ready") void markReady();
		else if (action.kind === "finish") panel.archiveOrDeleteWorktree();
		else if (confirming) void merge();
		else confirming = true;
	};

	// The log of a job, read when its card opens.
	const logs = new SvelteMap<string, string | Error>();
	const asked = new Set<string>();
	const readLog = async (job: CheckJob) => {
		const { match, client } = calls();
		const { request } = source;
		if (!request) throw new Error("There is no request");
		const { log } = await client.request("sc.getJobLog", {
			repo: match.repo,
			number: request.number,
			jobId: job.id,
		});
		return log;
	};
	const loadLog = (job: CheckJob) => {
		if (!job.hasLog || asked.has(job.id)) return;
		asked.add(job.id);
		readLog(job).then(
			(log) => logs.set(job.id, log),
			(reason: unknown) =>
				logs.set(
					job.id,
					reason instanceof Error ? reason : new Error(String(reason)),
				),
		);
	};

	const opened = new SvelteMap<string, boolean>();
	const isOpen = (job: CheckJob) =>
		opened.get(job.id) ?? job.status === "failed";

	const fix = async (job: CheckJob) => {
		const { request } = source;
		if (!request) return;
		if (chat === undefined) {
			problem = "Start a chat to fix the check with an agent";
			return;
		}
		await act(async () => {
			const log = await readLog(job);
			await panel.agents.prompt(
				chat ?? "",
				fixRequest(request, job, log, source.terms),
				[],
			);
			sent = job.id;
		});
	};

	// New issue on a failed job: the end of its log, cut as Fix with agent
	// cuts it, quoted with a link to the run.
	const newIssue = (job: CheckJob) =>
		act(async () => {
			const log = await readLog(job);
			panel.newIssue.open({
				kind: "log",
				title: `Check ${job.name} failed`,
				text: logEnd(log),
				url: job.url,
			});
		});

	// The job row with focus, or the first failed job.
	const focusedJob = () => {
		const id =
			document.activeElement instanceof HTMLElement
				? document.activeElement.closest<HTMLElement>("[data-job]")?.dataset[
						"job"
					]
				: undefined;
		const { request } = source;
		const jobs = request ? request.checks : [];
		return (
			jobs.find((job) => job.id === id && job.status === "failed") ??
			jobs.find((job) => job.status === "failed")
		);
	};

	const openLink = () => {
		const link = source.request?.url;
		if (link !== undefined) window.open(link);
	};
	const copyLink = () => {
		const link = source.request?.url;
		if (link !== undefined) panel.copy(link).catch(fail);
	};
	registerCommands(panel.commands, {
		"pull-requests.request.submit": submit,
		"pull-requests.request.generate": () => void generate(),
		"pull-requests.request.fix": () => {
			const job = focusedJob();
			if (job !== undefined) void fix(job);
		},
		"pull-requests.request.open": openLink,
		"pull-requests.request.copy": copyLink,
		"pull-requests.request.refresh": () => {
			void source.refresh().catch(fail);
			if (source.request === null) void readGit();
		},
		"pull-requests.request.review": reviewBranch,
		"pull-requests.request.compose": () => titleBox?.focus(),
		"pull-requests.request.merge": () => {
			if (primary?.kind === "merge" || primary?.kind === "ready") submit();
		},
	});
	// Registered only while there is a question to back out of, so Escape is
	// free otherwise.
	registerCommands(
		panel.commands,
		{
			"pull-requests.request.cancel": () => {
				confirming = false;
			},
		},
		() => confirming,
	);

	return {
		source,
		get title() {
			return title();
		},
		set title(value: string) {
			if (value !== title())
				write({ title: value, description: description() });
		},
		get description() {
			return description();
		},
		set description(value: string) {
			if (value !== description())
				write({ title: title(), description: value });
		},
		get target() {
			return target;
		},
		set target(value: string) {
			if (value === target) return;
			target = value;
			targetDirty = true;
			clearTimeout(targetTimer);
			targetTimer = setTimeout(() => {
				if (source.request === null) void readGit();
			}, 150);
		},
		get draft() {
			return draft;
		},
		set draft(value: boolean) {
			draft = value;
		},
		get method() {
			return method;
		},
		set method(value: MergeMethod) {
			method = value;
		},
		get commits() {
			return subjects.length;
		},
		get unpushed() {
			return unpushed;
		},
		get generating() {
			return generating;
		},
		get busy() {
			return busy;
		},
		get confirming() {
			return confirming;
		},
		get problem() {
			return problem;
		},
		get pushing() {
			return pushing;
		},
		get pushFailed() {
			return pushFailed;
		},
		cancelPush: () => void panel.git.cancel().catch(fail),
		async openTerminal() {
			panel.terminals.show(await panel.terminals.create());
		},
		// The job whose log the agent was sent, until another is.
		get sent() {
			return sent;
		},
		get primary() {
			return primary;
		},
		get lead() {
			return lead;
		},
		get lacking() {
			return lacking;
		},
		runLead,
		// The branch has no commits beyond the default branch yet.
		get empty() {
			return repo?.base?.ahead === 0;
		},
		get uncommitted() {
			return uncommitted ?? 0;
		},
		get subjects() {
			return subjects;
		},
		// The target choices, the chosen one first if the remote lacks it.
		get targets() {
			return targets.includes(target) ? targets : [target, ...targets];
		},
		get issue() {
			return panel.worktree.issue;
		},
		attachTitle: ((element: HTMLElement) => {
			titleBox = element;
			return () => {
				titleBox = undefined;
			};
		}) satisfies Attachment<HTMLElement>,
		get branch() {
			return panel.worktree.branch;
		},
		// The review's verdict and open Must findings, null without one.
		get reviewed() {
			return reviewed;
		},
		reviewBranch,
		showReview,
		canGenerate: () => subjects.length > 0 && !generating,
		generate: () => void generate(),
		submit,
		cancelConfirm() {
			confirming = false;
		},
		fix: (job: CheckJob) => void fix(job),
		newIssue: (job: CheckJob) => void newIssue(job),
		isOpen,
		toggle(job: CheckJob) {
			opened.set(job.id, !isOpen(job));
			if (!isOpen(job)) return;
			loadLog(job);
		},
		// Failed jobs open by themselves, so their logs are read as they show.
		loadLog,
		log: (job: CheckJob) => logs.get(job.id),
		tail(log: string) {
			return log.trimEnd().split("\n").slice(-TAIL_LINES).join("\n");
		},
		open: openLink,
		copy: copyLink,
		signIn: () => panel.openSettings("connectors"),
	};
};

export type PullRequestPanel = ReturnType<typeof createPullRequestPanel>;
