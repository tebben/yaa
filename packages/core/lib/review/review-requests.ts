import type { CoreProtocol } from "@yaa/contracts/core-protocol";
import type { reviewRequests } from "@yaa/contracts/review";
import type { Handlers } from "@yaa/contracts/server";
import type { GeneratedText } from "../generate/generated-text.ts";
import type { Reviews } from "./reviews.ts";

const done = {};

export const createReviewRequests = (
	reviews: Reviews,
	generate: Pick<GeneratedText, "reviewSummary">,
): Pick<Handlers<CoreProtocol>, keyof typeof reviewRequests> => ({
	"review.generateSummary": async ({ worktree, ids }) => ({
		text: await generate.reviewSummary(worktree, reviews.report(worktree, ids)),
	}),
	"review.get": async ({ worktree }) => ({ review: reviews.get(worktree) }),
	"review.prepare": ({ worktree }) => reviews.prepare(worktree),
	"review.start": async ({ worktree, ...options }) => {
		await reviews.start(worktree, options);
		return done;
	},
	"review.reference": async ({ worktree, reference }) => {
		await reviews.addReference(worktree, reference);
		return done;
	},
	"review.ask": async ({ worktree, id, text }) => {
		await reviews.ask(worktree, id, text);
		return done;
	},
	"review.fix": async ({ worktree, ids, note }) => {
		await reviews.fix(worktree, ids, note);
		return done;
	},
	"review.verify": async ({ worktree, ids }) => {
		await reviews.verify(worktree, ids);
		return done;
	},
	"review.rereview": async ({ worktree }) => {
		await reviews.rereview(worktree);
		return done;
	},
	"review.cancelQueued": async ({ worktree, id }) => {
		await reviews.cancelQueued(worktree, id);
		return done;
	},
	"review.rebase": async ({ worktree }) => {
		await reviews.rebase(worktree);
		return done;
	},
	"review.plan": ({ worktree, ids }) => reviews.plan(worktree, ids),
	"review.publish": ({ worktree, ids, verdict, body }) =>
		reviews.publish(worktree, ids, verdict, body),
	"review.replyToHost": async ({ worktree, id, text }) => {
		await reviews.replyToHost(worktree, id, text);
		return done;
	},
	"review.draftReplies": async ({ worktree, ids }) => {
		await reviews.draftReplies(worktree, ids);
		return done;
	},
	"review.clearDraft": async ({ worktree, id }) => {
		await reviews.clearDraft(worktree, id);
		return done;
	},
	"review.secondOpinion": async ({ worktree, ...options }) => {
		await reviews.secondOpinion(worktree, options);
		return done;
	},
	"review.syncComments": async ({ worktree }) => {
		await reviews.syncComments(worktree);
		return done;
	},
});
