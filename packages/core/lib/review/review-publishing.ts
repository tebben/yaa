import type { Annotation, AnnotationAnchor } from "@yaa/contracts/annotations";
import type {
	PublishPlan,
	PublishVerdict,
	Review,
} from "@yaa/contracts/review";
import type { ReviewComment } from "@yaa/contracts/source-control";
import type { Annotations } from "../annotations/annotations.ts";
import { createKeyedQueue } from "../git/keyed-queue.ts";
import { diffLines, placeAnnotation, publishPlan } from "./publish-plan.ts";
import type { AnchorInput } from "./review-findings.ts";
import type { ReviewGit, ReviewHost } from "./review-ports.ts";

// The review's side on the source-control host: reviewers' threads read in as
// annotations, findings published as a review, and replies to threads
// (docs/spec/14-review.md).
export const createReviewPublishing = ({
	annotations,
	host,
	git,
	dir,
	found,
	annotation,
	anchorFor,
}: {
	annotations: Annotations;
	host: ReviewHost;
	git: ReviewGit;
	// The worktree's folder.
	dir(id: string): string;
	found(id: string): Review;
	annotation(id: string, annotationId: string): Annotation;
	anchorFor(
		id: string,
		review: Review,
		input: AnchorInput,
	): Promise<AnnotationAnchor>;
}) => {
	const readComments = async (id: string) => {
		const review = found(id);
		if (review.request === null) return;
		const request = await host.request(id);
		const comments = await host.comments(id, review.request.number);
		const account = request?.account?.toLowerCase();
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

	const planFacts = async (id: string, ids: readonly string[]) => {
		const review = found(id);
		const request = await host.request(id);
		if (request === null) {
			throw new Error("This branch has no change request to publish to");
		}
		const folder = dir(id);
		const head = request.request.headSha;
		const known = (await git.commitOf(folder, head)) !== undefined;
		const local = await git.commitOf(folder, "HEAD");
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
			const [current, atHead] = await Promise.all([
				git.read(folder, "worktree", path),
				known ? git.read(folder, { commit: head }, path) : undefined,
			]);
			if (atHead === undefined || current !== atHead) {
				changedSinceHead.add(path);
			}
		}
		const facts = {
			lines: known
				? diffLines(await git.diffBetween(folder, review.base.commit, head))
				: new Map(),
			base: review.base.commit,
			changedSinceHead,
			needsPush: local !== head,
		};
		return {
			request,
			plan: publishPlan(picked, facts),
			placed: picked.map((one) => placeAnnotation(one, facts)),
		};
	};

	// One sync at a time per worktree, so two never add the same thread.
	const syncs = createKeyedQueue();

	return {
		// Reviewers' threads as annotations by their authors.
		syncComments: (id: string) => syncs.run(id, () => readComments(id)),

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
			const comments = placed.flatMap((where) =>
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
	};
};
