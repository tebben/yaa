import type { PromptReview } from "@yaa/contracts/agent-events";
import { snippetAt, textLines } from "@yaa/contracts/annotation-anchor";
import {
	type Annotation,
	type AnnotationAnchor,
	type AnnotationSource,
	matchesAnnotationId,
} from "@yaa/contracts/annotations";
import type {
	Review,
	ReviewReference,
	ReviewRequest,
	ReviewStart,
	ReviewView,
} from "@yaa/contracts/review";
import { reviewReport } from "@yaa/contracts/review-report";
import type { Annotations } from "../annotations/annotations.ts";
import type { ReviewStore } from "../storage/review-store.ts";
import { type AnchorInput, createReviewFindings } from "./review-findings.ts";
import {
	askMessage,
	closedIssues,
	draftRepliesMessage,
	fixMessage,
	type ReferenceText,
	rereviewMessage,
	secondOpinionMessage,
	startMessage,
	verifyFixMessage,
} from "./review-messages.ts";
import type {
	HostRequest,
	ReviewAgents,
	ReviewGit,
	ReviewHost,
	ReviewWorktree,
} from "./review-ports.ts";
import { createReviewPublishing } from "./review-publishing.ts";

export type ReviewsOptions = {
	store: ReviewStore;
	annotations: Annotations;
	worktree(id: string): ReviewWorktree;
	git: ReviewGit;
	host: ReviewHost;
	agents: ReviewAgents;
	// The `review.prompt` setting.
	instructions(): string;
	// Whether the worktree has a `code-review` skill.
	skill(dir: string): Promise<boolean>;
	changed(worktree: string, review: ReviewView | null): void;
	failed(worktree: string, what: string, error: unknown): void;
	now?: () => number;
};

const reviewRequest = ({
	request,
	term,
	fork,
}: HostRequest): ReviewRequest => ({
	number: request.number,
	title: request.title,
	url: request.url,
	author: request.author,
	headSha: request.headSha,
	term,
	fork,
});

const isOwn = (found: HostRequest | null) =>
	found === null ||
	(found.account !== undefined &&
		found.account.toLowerCase() === found.request.author.toLowerCase());

// Worktrees' reviews, the queue of what waits for their chat's turn, and what
// the review tools and the panel do with them (docs/spec/14-review.md).
export const createReviews = ({
	store,
	annotations,
	worktree,
	git,
	host,
	agents,
	instructions,
	skill,
	changed,
	failed,
	now = Date.now,
}: ReviewsOptions) => {
	// Findings sent to fix whose verification turn runs once the fix turn ends.
	const pendingVerify = new Map<string, string[]>();
	// Worktrees whose review chat is starting: its agent reads its tools
	// before the review is saved.
	const starting = new Set<string>();

	const view = (id: string): ReviewView | null => {
		const review = store.get(id);
		if (review === undefined) return null;
		const queue = agents
			.queued(review.chat)
			.filter((one) => one.review?.worktree === id);
		return {
			...review,
			queued: [...new Set(queue.flatMap((one) => one.review?.ids ?? []))],
			waiting: queue.length,
			actions: queue.map(({ id, label }) => ({
				id,
				label: label ?? "Review action",
			})),
		};
	};
	const emit = (id: string) => changed(id, view(id));

	const found = (id: string): Review => {
		const review = store.get(id);
		if (review === undefined) throw new Error("This worktree has no review");
		return review;
	};
	const save = (review: Review) => {
		store.save(review);
		emit(review.worktree);
	};

	// Sends to the review's chat, or queues while its turn runs.
	const send = async (
		id: string,
		text: string,
		ids: readonly string[],
		label = "Ask about annotations",
		action: PromptReview["action"] = "ask",
	) => {
		const { chat } = found(id);
		await agents.prompt(chat, text, {
			label,
			review: { worktree: id, ids: [...ids], action },
		});
	};

	const annotation = (id: string, annotationId: string): Annotation => {
		const one = annotations
			.current(id)
			.find((other) => matchesAnnotationId(other, annotationId));
		if (one === undefined) throw new Error(`No annotation ${annotationId}`);
		return one;
	};

	const referenceText = async (
		id: string,
		reference: ReviewReference,
	): Promise<ReferenceText | undefined> => {
		switch (reference.kind) {
			case "request": {
				const found = await host.request(id);
				return found === null
					? undefined
					: {
							title: `${found.term} #${found.request.number}: ${found.request.title}`,
							text: found.request.description,
						};
			}
			case "issue": {
				const issue = await host.issue(id, reference.key);
				return {
					title: `Issue ${reference.key}: ${issue.title}`,
					text: issue.description,
				};
			}
			case "file": {
				const text = await git.read(
					worktree(id).path,
					"worktree",
					reference.path,
				);
				return text === undefined ? undefined : { title: reference.path, text };
			}
			case "text":
				return { title: "What the change should do", text: reference.text };
		}
	};

	const facts = async (review: Review) => {
		const id = review.worktree;
		const texts = await Promise.all(
			review.references.map((reference) =>
				referenceText(id, reference).catch((error: unknown) => {
					failed(id, "reading a review reference", error);
					return undefined;
				}),
			),
		);
		return {
			review,
			commits: await git.subjectsSince(worktree(id).path, review.base.commit),
			references: texts.filter((text) => text !== undefined),
			annotations: annotations.current(id),
		};
	};

	const anchorFor = async (
		id: string,
		review: Review,
		{ path, startLine, endLine, side }: AnchorInput,
	): Promise<AnnotationAnchor> => {
		if (path === undefined || path === "") {
			return { scope: "change" };
		}
		const source: AnnotationSource =
			side === "base" ? { commit: review.base.commit } : "worktree";
		const text = await git.read(worktree(id).path, source, path);
		if (text === undefined) {
			throw new Error(
				`${path} is not there ${side === "base" ? "at the base" : "in the worktree"}, or cannot be read`,
			);
		}
		if (startLine === undefined) return { scope: "file", path };
		const end = endLine ?? startLine;
		const lines = textLines(text);
		if (end < startLine || end > lines.length) {
			throw new Error(
				`${path} has ${lines.length} lines; lines ${startLine}-${end} are not in it`,
			);
		}
		return {
			scope: "lines",
			path,
			source,
			startLine,
			endLine: end,
			snippet: snippetAt(lines, startLine, end),
		};
	};

	const publishing = createReviewPublishing({
		annotations,
		host,
		git,
		dir: (id) => worktree(id).path,
		found,
		annotation,
		anchorFor,
	});
	const { syncComments } = publishing;

	return {
		get: view,
		has: (id: string) => starting.has(id) || store.get(id) !== undefined,
		// The review chat of the worktree; undefined without a review.
		chat: (id: string) => store.get(id)?.chat,
		send,
		queueChanged(id: string, chat: string) {
			if (store.get(id)?.chat === chat) emit(id);
		},
		async promptStarted(chat: string, detail: PromptReview) {
			const review = store.get(detail.worktree);
			if (review?.chat !== chat || detail.action !== "fix") return;
			pendingVerify.set(detail.worktree, [
				...new Set([
					...(pendingVerify.get(detail.worktree) ?? []),
					...detail.ids,
				]),
			]);
			await annotations
				.edit(detail.worktree, detail.ids, ({ draft: _, ...one }) => ({
					...one,
					state: "sent",
					unread: false,
				}))
				.catch((error: unknown) =>
					failed(detail.worktree, "marking dispatched review findings", error),
				);
		},
		async cancelQueued(id: string, message: string) {
			const review = found(id);
			const queued = agents
				.queued(review.chat)
				.find((one) => one.id === message);
			if (queued?.review?.worktree !== id)
				throw new Error("This review action is no longer queued");
			agents.dequeue(review.chat, message);
		},

		async prepare(id: string): Promise<ReviewStart> {
			const tree = worktree(id);
			const found = await host.request(id).catch((error: unknown) => {
				failed(id, "reading the change request", error);
				return null;
			});
			const target = found?.request.targetBranch ?? tree.target;
			const changes = await git.branchChanges(tree.path, target);
			const references: ReviewReference[] = [];
			if (found !== null) {
				references.push({
					kind: "request",
					number: found.request.number,
					title: found.request.title,
					url: found.request.url,
				});
				for (const key of closedIssues(found.request.description)) {
					const issue = await host.issue(id, key).catch(() => undefined);
					if (issue !== undefined) {
						references.push({
							kind: "issue",
							key,
							title: issue.title,
							url: issue.url,
						});
					}
				}
			}
			if (
				tree.issue !== undefined &&
				!references.some(
					(one) => one.kind === "issue" && one.key === tree.issue?.key,
				)
			) {
				references.push({ kind: "issue", ...tree.issue });
			}
			return {
				base: changes.base,
				files: changes.files.length,
				added: changes.files.reduce((sum, file) => sum + (file.added ?? 0), 0),
				removed: changes.files.reduce(
					(sum, file) => sum + (file.removed ?? 0),
					0,
				),
				references,
				request: found === null ? null : reviewRequest(found),
				own: isOwn(found),
				bypass: tree.bypass,
				skill: await skill(tree.path),
				tools: agents.yaaServer(id),
			};
		},

		async start(
			id: string,
			options: {
				provider: string;
				references: ReviewReference[];
				focus?: string | undefined;
				skill: boolean;
				config?: { id: string; value: string } | undefined;
			},
		) {
			const tree = worktree(id);
			const before = store.get(id);
			const found = await host.request(id).catch((error: unknown) => {
				failed(id, "reading the change request", error);
				return null;
			});
			const base =
				before?.base ??
				(
					await git.branchChanges(
						tree.path,
						found?.request.targetBranch ?? tree.target,
					)
				).base;
			if (base === null) {
				throw new Error(
					"This branch has no base to review against: it is its target branch, or the target is not there",
				);
			}
			// Starting again continues the same chat, while it is the same agent's.
			const startChat = async () => {
				starting.add(id);
				try {
					return await agents.start(id, options.provider);
				} finally {
					starting.delete(id);
				}
			};
			const chat =
				before !== undefined &&
				agents.provider(before.chat) === options.provider
					? before.chat
					: await startChat();
			if (options.config !== undefined) {
				await agents.setConfig(chat, options.config.id, options.config.value);
			}
			const head = await git.commitOf(tree.path, "HEAD");
			const review: Review = {
				worktree: id,
				base,
				references: options.references,
				request: found === null ? null : reviewRequest(found),
				own: isOwn(found),
				chat,
				agent: agents.name(options.provider),
				...(options.focus === undefined || options.focus.trim() === ""
					? {}
					: { focus: options.focus.trim() }),
				...(before?.summary === undefined ? {} : { summary: before.summary }),
				...(before?.readingOrder === undefined
					? {}
					: { readingOrder: before.readingOrder }),
				...(before?.secondOpinion === undefined
					? {}
					: { secondOpinion: before.secondOpinion }),
				...(head === undefined ? {} : { reviewedCommit: head }),
				startedAt: before?.startedAt ?? now(),
			};
			save(review);
			await syncComments(id).catch((error: unknown) =>
				failed(id, "reading reviewers' comments", error),
			);
			await send(
				id,
				startMessage(instructions(), options.skill, await facts(review)),
				[],
				"Start review",
				"start",
			);
		},

		async addReference(id: string, reference: ReviewReference) {
			const review = found(id);
			save({ ...review, references: [...review.references, reference] });
		},

		// A question in a finding's thread, or a new annotation that is one.
		async ask(id: string, annotationId: string, question?: string) {
			found(id);
			// As it was before the question, which the message adds.
			const one = annotation(id, annotationId);
			if (question !== undefined) {
				await annotations.reply(id, annotationId, { kind: "you" }, question);
			}
			await send(
				id,
				askMessage(one, question),
				[annotationId],
				"Ask about finding",
			);
		},

		async fix(id: string, ids: readonly string[]) {
			found(id);
			const fixing = ids.map((annotationId) => annotation(id, annotationId));
			await send(
				id,
				fixMessage(fixing),
				ids,
				`Fix ${ids.length} finding${ids.length === 1 ? "" : "s"}`,
				"fix",
			);
		},

		async rereview(id: string) {
			const review = found(id);
			const dir = worktree(id).path;
			const open = annotations
				.current(id)
				.filter((one) => one.state === "open" || one.state === "sent");
			const since =
				review.reviewedCommit === undefined
					? undefined
					: {
							commit: review.reviewedCommit,
							commits: await git.subjectsSince(dir, review.reviewedCommit),
							changedFiles: await git.changedSince(dir, review.reviewedCommit),
						};
			const head = await git.commitOf(dir, "HEAD");
			if (head !== undefined && head !== review.reviewedCommit) {
				save({ ...review, reviewedCommit: head });
			}
			await send(id, rereviewMessage(open, since), [], "Re-review", "rereview");
		},

		async rebase(id: string) {
			const review = found(id);
			const tree = worktree(id);
			const changes = await git.branchChanges(tree.path, review.base.target);
			if (changes.base === null) {
				throw new Error(`${review.base.target} is not there to rebase onto`);
			}
			save({ ...review, base: changes.base });
			await annotations.refresh(id);
		},

		// What a turn of a chat ending sends next.
		turnEnded(chat: string, success = true) {
			for (const [id, ids] of pendingVerify) {
				const review = store.get(id);
				if (review?.chat !== chat || ids.length === 0) continue;
				pendingVerify.delete(id);
				if (!success) continue;
				const toVerify = annotations
					.current(id)
					.filter(
						(one) =>
							ids.includes(one.id) &&
							!(
								one.state === "resolved" &&
								one.finding?.evidence?.passed === true
							),
					);
				if (toVerify.length === 0) continue;
				agents
					.prompt(chat, verifyFixMessage(toVerify), {
						label: `Verify ${toVerify.length} fixed finding${toVerify.length === 1 ? "" : "s"}`,
						review: {
							worktree: id,
							ids: toVerify.map(({ id }) => id),
							action: "verify",
						},
					})
					.catch((error: unknown) => {
						failed(id, "verifying fixed review findings", error);
					});
			}
		},

		syncComments,
		plan: publishing.plan,
		publish: publishing.publish,
		replyToHost: publishing.replyToHost,

		// The report of the review with only the annotations picked to
		// publish, for a summary to be written from.
		report(id: string, ids: readonly string[]): string {
			const picked = new Set(ids);
			return reviewReport(
				found(id),
				annotations.current(id).filter((one) => picked.has(one.id)),
			);
		},

		async draftReplies(id: string, ids: readonly string[]) {
			found(id);
			const threads = ids.map((annotationId) => annotation(id, annotationId));
			if (threads.some((one) => one.author.kind !== "reviewer")) {
				throw new Error("Replies can only be drafted for reviewers' threads");
			}
			await send(
				id,
				draftRepliesMessage(threads),
				ids,
				`Draft ${ids.length} replies`,
				"draftReplies",
			);
		},

		async clearDraft(id: string, annotationId: string) {
			found(id);
			annotation(id, annotationId);
			await annotations.edit(id, [annotationId], ({ draft: _, ...one }) => one);
		},

		async secondOpinion(
			id: string,
			options: {
				provider: string;
				skill: boolean;
				config?: { id: string; value: string } | undefined;
			},
		) {
			const review = found(id);
			const chat = await agents.start(id, options.provider);
			if (options.config !== undefined) {
				await agents.setConfig(chat, options.config.id, options.config.value);
			}
			const next: Review = {
				...review,
				secondOpinion: { chat, agent: agents.name(options.provider) },
			};
			save(next);
			await agents.prompt(
				chat,
				secondOpinionMessage(instructions(), options.skill, await facts(next)),
			);
		},

		// The tools' side (docs/spec/14-review.md, Tools the agent gets).
		tools: createReviewFindings({
			annotations,
			found,
			save,
			annotation,
			anchorFor,
			facts,
			now,
		}),
	};
};

export type Reviews = ReturnType<typeof createReviews>;
