import {
	type Annotation,
	isOpen as stillOpen,
} from "@yaa/contracts/annotations";
import { fixRequest, mergeBlocker } from "@yaa/contracts/change-requests";
import { errorMessage } from "@yaa/contracts/errors";
import type { ReviewView } from "@yaa/contracts/review";
import {
	type CheckJob,
	type MergeMethod,
	mergeMethod as mergeMethodSchema,
	sourceControlProtocol,
} from "@yaa/contracts/source-control";
import type { PanelContext } from "@yaa/plugin-api/ui";
import { SvelteMap } from "svelte/reactivity";
import { prefill, withIssue } from "../prefill.ts";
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

// The worktree's request: creating it, how it stands, and what can be done
// about it (docs/spec/06-git-review-pr.md).
export const createPullRequestPanel = (panel: PanelContext) => {
	const source = createRequestSource(panel);

	let title = $state("");
	let description = $state("");
	let target = $state(panel.project.defaultBranch);
	let draft = $state(false);
	let subjects = $state.raw<readonly string[]>([]);
	// How many commits a push would send; null while the branch has no upstream.
	let unpushed = $state.raw<number | null>();
	let generating = $state(false);
	let busy = $state(false);
	let confirming = $state(false);
	let method = $state<MergeMethod>("merge");
	let problem = $state<string>();
	let sent = $state<string>();
	let chat: string | undefined;
	let formRead = false;

	const fail = (reason: unknown) => {
		problem = errorMessage(reason);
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

	// Reads what the form starts with: the project's target branch and merge
	// method, the branch's commits and whether it is published.
	const readForm = async () => {
		const config = await panel.connectors.projectConfig(panel.project.id);
		const configured = config.config["targetBranch"];
		if (typeof configured === "string" && configured !== "")
			target = configured;
		const chosen = mergeMethodSchema.safeParse(config.config["mergeMethod"]);
		if (chosen.success) method = chosen.data;
		const [listed, state] = await Promise.all([
			panel.git.branchSubjects(target),
			panel.git.state(),
		]);
		subjects = listed;
		unpushed = state.upstream === null ? null : state.upstream.ahead;
		({ title, description } = withIssue(
			prefill(listed, panel.worktree.branch),
			panel.worktree.issue?.key,
		));
	};
	$effect(() => {
		if (formRead || source.request !== null) return;
		formRead = true;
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
		try {
			({ title, description } = withIssue(
				await panel.git.generateRequest(target),
				panel.worktree.issue?.key,
			));
		} catch (error) {
			fail(error);
		} finally {
			generating = false;
		}
	};

	const create = () =>
		act(async () => {
			const { match, client } = calls();
			if (title.trim() === "") throw new Error("Write a title first");
			if (unpushed === null || (unpushed ?? 0) > 0) {
				await panel.git.run({ kind: "push", force: false });
			}
			await client.request("sc.createRequest", {
				repo: match.repo,
				title: title.trim(),
				description,
				sourceBranch: panel.worktree.branch,
				targetBranch: target,
				draft,
			});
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
				blocked:
					subjects.length === 0 ? "The branch has no commits yet" : undefined,
			} as const;
		}
		if (request.state === "merged") {
			return {
				kind: "finish",
				label: "Finish worktree",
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

	const submit = () => {
		const action = primary;
		if (action === undefined || action.blocked !== undefined) return;
		if (action.kind === "create") void create();
		else if (action.kind === "ready") void markReady();
		else if (action.kind === "finish") panel.finishWorktree();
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

	// The job row with focus, or the first failed job.
	let list: HTMLElement | undefined;
	const rows = () => [
		...(list?.querySelectorAll<HTMLButtonElement>("button[data-job]") ?? []),
	];
	const focusRow = (index: number) =>
		rows()[Math.min(Math.max(index, 0), rows().length - 1)]?.focus({
			focusVisible: true,
		});
	const focused = () =>
		rows().findIndex((row) => row === document.activeElement);
	panel.list({
		next: () => focusRow(focused() + 1),
		previous: () => focusRow(focused() - 1),
		enabled: () => !(document.activeElement instanceof HTMLTextAreaElement),
	});
	const focusedJob = () => {
		const id = rows()[focused()]?.dataset["job"];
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
		if (link !== undefined) navigator.clipboard.writeText(link).catch(fail);
	};
	const commands: Record<string, () => void> = {
		"pull-requests.request.submit": submit,
		"pull-requests.request.generate": () => void generate(),
		"pull-requests.request.fix": () => {
			const job = focusedJob();
			if (job !== undefined) void fix(job);
		},
		"pull-requests.request.open": openLink,
		"pull-requests.request.copy": copyLink,
		"pull-requests.request.refresh": () => void source.refresh().catch(fail),
		"pull-requests.request.review": reviewBranch,
	};
	for (const [command, run] of Object.entries(commands)) {
		panel.commands.register(command, run);
	}
	// Registered only while there is a question to back out of, so Escape is
	// free otherwise.
	$effect(() => {
		if (!confirming) return;
		const cancel = panel.commands.register(
			"pull-requests.request.cancel",
			() => {
				confirming = false;
			},
		);
		return () => cancel.dispose();
	});

	return {
		source,
		get title() {
			return title;
		},
		set title(value: string) {
			title = value;
		},
		get description() {
			return description;
		},
		set description(value: string) {
			description = value;
		},
		get target() {
			return target;
		},
		set target(value: string) {
			target = value;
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
		// The job whose log the agent was sent, until another is.
		get sent() {
			return sent;
		},
		get primary() {
			return primary;
		},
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
		attachList: (element: HTMLElement) => {
			list = element;
			return () => {
				list = undefined;
			};
		},
	};
};

export type PullRequestPanel = ReturnType<typeof createPullRequestPanel>;
