import { randomUUID } from "node:crypto";
import type { YaaServerState } from "@yaa/contracts/agent-context";
import type { PromptReview, QueuedPrompt } from "@yaa/contracts/agent-events";
import { snippetAt, textLines } from "@yaa/contracts/annotation-anchor";
import {
	type Annotation,
	type AnnotationAnchor,
	type AnnotationSource,
	type Finding,
	matchesAnnotationId,
} from "@yaa/contracts/annotations";
import type {
	PublishPlan,
	PublishVerdict,
	ReadingOrderEntry,
	Review,
	ReviewReference,
	ReviewRequest,
	ReviewStart,
	ReviewSummary,
	ReviewView,
} from "@yaa/contracts/review";
import { reviewReport } from "@yaa/contracts/review-report";
import type {
	ChangeRequest,
	DraftReviewComment,
	ReviewComment,
} from "@yaa/contracts/source-control";
import type { BranchChanges } from "@yaa/contracts/worktree-files";
import type { Annotations } from "../annotations/annotations.ts";
import { createKeyedQueue } from "../git/keyed-queue.ts";
import type { ReviewStore } from "../storage/review-store.ts";
import { diffLines, placeAnnotation, publishPlan } from "./publish-plan.ts";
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

// The worktree as a review needs it.
export type ReviewWorktree = {
	path: string;
	// The branch a review compares with when there is no request.
	target: string;
	issue: { key: string; title: string; url: string } | undefined;
	bypass: boolean;
};

// The change request of the worktree's branch on the source-control host,
// and the account signed in there.
export type HostRequest = {
	request: ChangeRequest;
	term: string;
	fork: boolean;
	account: string | undefined;
};

export type ReviewHost = {
	request(worktree: string): Promise<HostRequest | null>;
	issue(
		worktree: string,
		key: string,
	): Promise<{ title: string; description: string; url: string }>;
	submit(
		worktree: string,
		review: {
			number: number;
			headSha: string;
			outcome: PublishVerdict;
			body: string;
			comments: DraftReviewComment[];
		},
	): Promise<{ url: string; outcome: PublishVerdict }>;
	reply(
		worktree: string,
		reply: {
			number: number;
			commentId: string;
			threadId: string | undefined;
			body: string;
		},
	): Promise<ReviewComment>;
	comments(worktree: string, number: number): Promise<ReviewComment[]>;
};

export type ReviewGit = {
	branchChanges(dir: string, target: string): Promise<BranchChanges>;
	subjectsSince(dir: string, commit: string): Promise<string[]>;
	diffBetween(dir: string, from: string, to: string): Promise<string>;
	changedSince(dir: string, commit: string): Promise<string[]>;
	commitOf(dir: string, revision: string): Promise<string | undefined>;
	// The text of a file in the source; undefined when there is none.
	read(
		dir: string,
		source: AnnotationSource,
		path: string,
	): Promise<string | undefined>;
};

export type ReviewAgents = {
	start(worktree: string, provider: string): Promise<string>;
	setConfig(chat: string, configId: string, value: string): Promise<void>;
	// Whether the worktree's agents get the `yaa` server, with the review tools.
	yaaServer(worktree: string): YaaServerState;
	prompt(
		chat: string,
		text: string,
		details?: Pick<QueuedPrompt, "label" | "review">,
	): Promise<void>;
	queued(chat: string): QueuedPrompt[];
	dequeue(chat: string, message: string): QueuedPrompt;
	// The provider's name, which its findings are signed with.
	name(provider: string): string;
	// The chat's provider; undefined when the chat is gone.
	provider(chat: string): string | undefined;
};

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

// What an agent gives for a finding's place: nothing for the whole change, a
// path for a whole file, lines on the new side or the base's.
export type AnchorInput = {
	path?: string | undefined;
	startLine?: number | undefined;
	endLine?: number | undefined;
	side?: "new" | "base" | undefined;
};

export type FindingInput = AnchorInput &
	Finding & { title: string; body: string };

export type FindingUpdate = {
	id: string;
	title?: string | undefined;
	body?: string | undefined;
	weight?: Finding["weight"] | undefined;
	suggestion?: string | undefined;
	evidence?: Finding["evidence"] | undefined;
	state?: "resolved" | "withdrawn" | undefined;
	note?: string | undefined;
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

// The agent of the review's chat or of its second opinion's, by the chat
// whose agent calls a tool.
const callerOf = (review: Review, chat: string) =>
	review.secondOpinion?.chat === chat
		? { second: review.secondOpinion, name: review.secondOpinion.agent }
		: { second: undefined, name: review.agent };

const isOwn = (found: HostRequest | null) =>
	found === null ||
	(found.account !== undefined &&
		found.account.toLowerCase() === found.request.author.toLowerCase());

// Whether a second-opinion finding matches an existing finding on the same
// axis and overlapping place, so it can be marked agreed instead of duplicated.
const sameFinding = (
	existing: Annotation,
	axis: Finding["axis"],
	anchor: AnnotationAnchor,
	callerAgent: string,
): boolean => {
	if (
		existing.finding === undefined ||
		existing.finding.axis !== axis ||
		(existing.state !== "open" && existing.state !== "sent") ||
		(existing.author.kind === "agent" && existing.author.name === callerAgent)
	) {
		return false;
	}
	const a = existing.anchor;
	if (a.scope === "change" && anchor.scope === "change") return true;
	if (a.scope === "change" || anchor.scope === "change") return false;
	if (a.path !== anchor.path) return false;
	if (a.scope === "file" || anchor.scope === "file") return true;
	return a.startLine <= anchor.endLine + 2 && anchor.startLine <= a.endLine + 2;
};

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

	// One sync at a time per worktree, so two never add the same thread.
	const syncs = createKeyedQueue();
	// Reviewers' threads as annotations by their authors.
	const syncComments = (id: string) => syncs.run(id, () => readComments(id));
	const readComments = async (id: string) => {
		const review = found(id);
		if (review.request === null) return;
		const found_ = await host.request(id);
		const comments = await host.comments(id, review.request.number);
		const account = found_?.account?.toLowerCase();
		const threads = new Map<string, ReviewComment[]>();
		for (const comment of comments.toSorted(
			(a, b) => a.createdAt - b.createdAt,
		)) {
			const key = comment.threadId ?? comment.id;
			threads.set(key, [...(threads.get(key) ?? []), comment]);
		}
		const existing = annotations.current(id);
		for (const [thread, [first, ...rest]] of threads) {
			if (first === undefined) continue;
			// The user's own comments are theirs to see on the host.
			if (first.author.toLowerCase() === account) continue;
			const replies = rest.map((comment) => ({
				id: comment.id,
				author: { kind: "reviewer" as const, login: comment.author },
				text: comment.body,
				at: comment.createdAt,
			}));
			const known = existing.find((one) => one.thread === thread);
			if (known !== undefined) {
				const local = known.replies.filter(
					(reply) => !rest.some((comment) => comment.id === reply.id),
				);
				await annotations.edit(id, [known.id], (one) => ({
					...one,
					replies: [
						...replies,
						...local.filter((reply) => reply.author.kind !== "reviewer"),
					],
					state: first.resolved ? "resolved" : one.state,
				}));
				continue;
			}
			const anchor = await anchorFor(id, review, {
				path: first.path,
				startLine: first.startLine,
				endLine: first.endLine,
				side: first.side === "old" ? "base" : "new",
			}).catch(() => ({ scope: "file" as const, path: first.path }));
			await annotations.add(
				id,
				{ anchor, text: first.body },
				{
					author: { kind: "reviewer", login: first.author },
					replies,
					thread,
					state: first.resolved ? "resolved" : "open",
					published: first.url === undefined ? {} : { url: first.url },
					at: first.createdAt,
				},
			);
		}
	};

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

		// The report of the review with only the annotations picked to
		// publish, for a summary to be written from.
		report(id: string, ids: readonly string[]): string {
			const picked = new Set(ids);
			return reviewReport(
				found(id),
				annotations.current(id).filter((one) => picked.has(one.id)),
			);
		},

		async plan(id: string, ids: readonly string[]): Promise<PublishPlan> {
			return (await planFacts(id, ids)).plan;
		},

		async publish(
			id: string,
			ids: readonly string[],
			outcome: PublishVerdict,
			body: string,
		) {
			const review = found(id);
			const { request, placed } = await planFacts(id, ids);
			if (review.own && outcome !== "comment") {
				throw new Error(
					"Hosts take only comments on your own request: publish them as a comment",
				);
			}
			const comments = placed.flatMap(({ placed: where }) =>
				"inline" in where ? [where.inline] : [],
			);
			const { url, outcome: recorded } = await host.submit(id, {
				number: request.request.number,
				headSha: request.request.headSha,
				outcome,
				body,
				comments,
			});
			await annotations.edit(id, ids, (one) => ({
				...one,
				pick: "yes",
				published: { url },
			}));
			return { url, verdict: recorded };
		},

		async replyToHost(id: string, annotationId: string, text: string) {
			const review = found(id);
			const one = annotation(id, annotationId);
			if (review.request === null || one.thread === undefined) {
				throw new Error("Only a reviewer's thread can be answered on the host");
			}
			const last = [...one.replies]
				.reverse()
				.find((reply) => reply.author.kind === "reviewer");
			const comment = await host.reply(id, {
				number: review.request.number,
				commentId: last?.id ?? one.thread,
				threadId: one.thread,
				body: text,
			});
			await annotations.edit(
				id,
				[annotationId],
				({ draft: _, ...current }) => ({
					...current,
					replies: [
						...current.replies,
						{
							id: comment.id,
							author: { kind: "you" },
							text,
							at: comment.createdAt,
						},
					],
				}),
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
		tools: {
			async context(id: string) {
				const review = found(id);
				return { review, facts: await facts(review) };
			},
			async addFinding(id: string, chat: string, input: FindingInput) {
				const review = found(id);
				const anchor = await anchorFor(id, review, input);
				const { second, name: caller } = callerOf(review, chat);
				if (second !== undefined) {
					const match = annotations
						.current(id)
						.find((one) => sameFinding(one, input.axis, anchor, caller));
					if (match !== undefined) {
						const [updated] = await annotations.edit(
							id,
							[match.id],
							(current) => ({
								...current,
								...(current.finding === undefined
									? {}
									: {
											finding: {
												...current.finding,
												agreedBy: [
													...new Set([
														...(current.finding.agreedBy ?? []),
														caller,
													]),
												],
											},
										}),
								replies: [
									...current.replies,
									{
										id: randomUUID(),
										author: { kind: "agent", name: caller },
										text: `Agreed: ${input.title}\n\n${input.body}`,
										at: now(),
									},
								],
							}),
						);
						if (updated !== undefined) return updated;
					}
				}
				return annotations.add(
					id,
					{ anchor, text: input.body },
					{
						author: { kind: "agent", name: caller },
						title: input.title,
						finding: {
							axis: input.axis,
							weight: input.weight,
							...(input.suggestion === undefined
								? {}
								: { suggestion: input.suggestion }),
							...(input.evidence === undefined
								? {}
								: { evidence: input.evidence }),
						},
						unread: true,
					},
				);
			},
			async updateFinding(id: string, chat: string, update: FindingUpdate) {
				const review = found(id);
				const one = annotation(id, update.id);
				const own = one.author.kind === "agent" && one.finding !== undefined;
				const edits =
					update.title !== undefined ||
					update.body !== undefined ||
					update.weight !== undefined ||
					update.suggestion !== undefined;
				if (!own && (edits || update.state === "withdrawn")) {
					throw new Error(
						"Only your own findings can be changed or withdrawn; reply in the thread instead",
					);
				}
				if (update.state === "withdrawn") {
					await annotations.remove(id, one.id);
					return;
				}
				await annotations.edit(id, [one.id], (current) => ({
					...current,
					title: update.title ?? current.title,
					text: update.body ?? current.text,
					...(current.finding === undefined
						? {}
						: {
								finding: {
									...current.finding,
									weight: update.weight ?? current.finding.weight,
									...(update.suggestion === undefined
										? {}
										: { suggestion: update.suggestion }),
									...(update.evidence === undefined
										? {}
										: { evidence: update.evidence }),
								},
							}),
					state: update.state === "resolved" ? "resolved" : current.state,
					replies:
						update.note === undefined
							? current.replies
							: [
									...current.replies,
									{
										id: randomUUID(),
										author: {
											kind: "agent",
											name: callerOf(review, chat).name,
										},
										text: update.note,
										at: now(),
									},
								],
				}));
			},
			async reply(
				id: string,
				chat: string,
				annotationId: string,
				text: string,
			) {
				const review = found(id);
				const one = annotation(id, annotationId);
				await annotations.reply(
					id,
					one.id,
					{ kind: "agent", name: callerOf(review, chat).name },
					text,
				);
			},
			setSummary(id: string, chat: string, summary: ReviewSummary) {
				const review = found(id);
				const { second } = callerOf(review, chat);
				if (second !== undefined) {
					save({ ...review, secondOpinion: { ...second, summary } });
					return;
				}
				save({ ...review, summary });
			},
			setReadingOrder(id: string, files: ReadingOrderEntry[]) {
				save({ ...found(id), readingOrder: files });
			},
			async suggestPublish(id: string, ids: readonly string[]) {
				found(id);
				await annotations.edit(id, ids, (one) => ({
					...one,
					pick: one.pick === "no" ? "suggested" : one.pick,
				}));
			},
			async draftReply(
				id: string,
				annotationId: string,
				kind: "reply" | "fix",
				text: string,
			) {
				found(id);
				const one = annotation(id, annotationId);
				if (one.author.kind !== "reviewer") {
					throw new Error("Only a reviewer's thread can have a drafted reply");
				}
				await annotations.edit(id, [one.id], (current) => ({
					...current,
					draft: { kind, text, at: now() },
				}));
			},
		},
	};

	async function planFacts(id: string, ids: readonly string[]) {
		const review = found(id);
		const request = await host.request(id);
		if (request === null) {
			throw new Error("This branch has no change request to publish to");
		}
		const dir = worktree(id).path;
		const head = request.request.headSha;
		const known = (await git.commitOf(dir, head)) !== undefined;
		const local = await git.commitOf(dir, "HEAD");
		const picked = ids.map((one) => annotation(id, one));
		const paths = [
			...new Set(
				picked.flatMap(({ anchor }) =>
					anchor.scope === "lines" && anchor.source === "worktree"
						? [anchor.path]
						: [],
				),
			),
		];
		const changedSinceHead = new Set<string>();
		for (const path of paths) {
			const [now_, atHead] = await Promise.all([
				git.read(dir, "worktree", path),
				known ? git.read(dir, { commit: head }, path) : undefined,
			]);
			if (atHead === undefined || now_ !== atHead) changedSinceHead.add(path);
		}
		const facts = {
			lines: known
				? diffLines(await git.diffBetween(dir, review.base.commit, head))
				: new Map(),
			base: review.base.commit,
			changedSinceHead,
			needsPush: local !== head,
		};
		return {
			request,
			plan: publishPlan(picked, facts),
			placed: picked.map((one) => ({
				one,
				placed: placeAnnotation(one, facts),
			})),
		};
	}
};

export type Reviews = ReturnType<typeof createReviews>;
