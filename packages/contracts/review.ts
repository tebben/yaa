// A worktree's review: the branch checked by an agent against what it was
// meant to do, whose findings are annotations (docs/spec/14-review.md,
// docs/decisions/0092-reviews-with-an-agent.md). Part of the core protocol.
import * as z from "zod";
import { yaaServerState } from "./agent-context.ts";
import { promptReview } from "./agent-events.ts";
import { reviewOutcome } from "./source-control.ts";
import { branchBase, commitHash } from "./worktree-files.ts";

// What the change is checked against. A request or an issue is read from its
// connector each time the agent is told about it.
export const reviewReference = z.discriminatedUnion("kind", [
	z.object({
		kind: z.literal("request"),
		number: z.number().int().positive(),
		title: z.string(),
		url: z.string(),
	}),
	z.object({
		kind: z.literal("issue"),
		key: z.string().min(1),
		title: z.string(),
		url: z.string(),
	}),
	z.object({ kind: z.literal("file"), path: z.string().min(1) }),
	z.object({ kind: z.literal("text"), text: z.string().trim().min(1) }),
]);

export const reviewVerdict = z.enum([
	"looksGood",
	"needsChanges",
	"needsDiscussion",
]);

// The agent's summary: a verdict, a paragraph, and the spec it used when it
// found one itself.
export const reviewSummary = z.object({
	verdict: reviewVerdict,
	text: z.string(),
	found: z.string().optional(),
});

// One file in the agent's suggested reading order, riskiest first.
export const readingOrderRisk = z.enum(["high", "medium", "low"]);
export const readingOrderEntry = z.object({
	path: z.string().min(1),
	risk: readingOrderRisk,
	summary: z.string().trim().min(1),
});

// The change request the branch has, as the review keeps it.
export const reviewRequest = z.object({
	number: z.number().int().positive(),
	title: z.string(),
	url: z.string(),
	author: z.string(),
	headSha: z.string(),
	// The host's word for it, such as `pull request`.
	term: z.string(),
	// From a fork, whose text anyone can write.
	fork: z.boolean(),
});

export const review = z.object({
	worktree: z.string(),
	base: branchBase,
	references: z.array(reviewReference),
	request: reviewRequest.nullable(),
	// The user's own branch: no request, or one the source-control
	// connector's signed-in account opened.
	own: z.boolean(),
	// The review's one chat, and its agent's name.
	chat: z.string(),
	agent: z.string(),
	// Reviewed with the worktree's `code-review` skill, not the instructions.
	skill: z.boolean().optional(),
	focus: z.string().optional(),
	summary: reviewSummary.optional(),
	readingOrder: z.array(readingOrderEntry).optional(),
	// A second agent's independent review of the same branch.
	secondOpinion: z
		.object({
			chat: z.string(),
			agent: z.string(),
			summary: reviewSummary.optional(),
		})
		.optional(),
	// HEAD when the branch was last reviewed or re-reviewed, so the next
	// re-review can inspect only what changed since.
	reviewedCommit: commitHash.optional(),
	startedAt: z.number().int(),
});

// The review as views see it: what core keeps, and what waits for the
// review chat's turn to end.
export const reviewView = review.extend({
	// The annotations a queued message is about.
	queued: z.array(z.string()),
	// Messages waiting, Re-review included.
	waiting: z.number().int().nonnegative(),
	actions: z.array(z.object({ id: z.string(), label: z.string() })),
	// The review action whose turn runs in the review's chat now.
	active: promptReview.pick({ action: true, ids: true }).nullable(),
});

// What the start card offers.
export const reviewStart = z.object({
	base: branchBase.nullable(),
	files: z.number().int().nonnegative(),
	added: z.number().int().nonnegative(),
	removed: z.number().int().nonnegative(),
	// What the app found to check it against.
	references: z.array(reviewReference),
	request: reviewRequest.nullable(),
	own: z.boolean(),
	// The agent will not change files, but its permission mode decides.
	bypass: z.boolean(),
	// A `code-review` skill the worktree has, to use instead of the built-in
	// instructions.
	skill: z.boolean(),
	// Whether core gives the worktree's agents its `yaa` server, which has the
	// review tools: off by the `agents.yaaTools` setting, or switched off for
	// the worktree, its project or the app (docs/spec/09-mcp-skills.md).
	tools: yaaServerState,
});

export const publishVerdict = reviewOutcome;

// Where each picked annotation would go when published.
export const publishPlan = z.object({
	inline: z.array(z.string()),
	summary: z.array(
		z.object({
			id: z.string(),
			why: z.enum(["change", "file", "notInDiff", "changed", "base"]),
		}),
	),
	// The branch has commits the request's head lacks.
	needsPush: z.boolean(),
});

const inWorktree = { worktree: z.string() };
const done = z.object({});
const ids = z.array(z.string()).min(1);
const note = z.string().trim().min(1).optional();

export const reviewRequests = {
	"review.get": {
		params: z.object(inWorktree),
		result: z.object({ review: reviewView.nullable() }),
	},
	"review.prepare": {
		params: z.object(inWorktree),
		result: reviewStart,
	},
	// Starts the review, or again, in its chat; the message is the user's,
	// visible in it.
	"review.start": {
		params: z.object({
			...inWorktree,
			provider: z.string().min(1),
			references: z.array(reviewReference),
			focus: z.string().optional(),
			skill: z.boolean(),
			// A config option to set on a new review chat, such as its model.
			config: z
				.object({ id: z.string().min(1), value: z.string().min(1) })
				.optional(),
		}),
		result: done,
	},
	// Adds to what the change is checked against.
	"review.reference": {
		params: z.object({ ...inWorktree, reference: reviewReference }),
		result: done,
	},
	// Asks the review's agent about an annotation, in its thread; without
	// text the annotation is the question.
	"review.ask": {
		params: z.object({
			...inWorktree,
			id: z.string(),
			text: z.string().trim().min(1).optional(),
		}),
		result: done,
	},
	// Sends findings to the review's agent to fix, with how the user wants
	// them fixed; a verification turn follows the fix.
	"review.fix": {
		params: z.object({ ...inWorktree, ids, note }),
		result: done,
	},
	// Has the agent check findings it was sent to fix again.
	"review.verify": { params: z.object({ ...inWorktree, ids }), result: done },
	// Checks what changed since the last reviewed commit, or the whole branch
	// again when nothing did.
	"review.rereview": { params: z.object(inWorktree), result: done },
	"review.cancelQueued": {
		params: z.object({ ...inWorktree, id: z.string() }),
		result: done,
	},
	// Takes the merge-base with the target again.
	"review.rebase": { params: z.object(inWorktree), result: done },
	"review.plan": {
		params: z.object({ ...inWorktree, ids: z.array(z.string()) }),
		result: publishPlan,
	},
	// A summary for publishing, written by the change requests' model from
	// the review and the picked annotations; takes seconds.
	"review.generateSummary": {
		params: z.object({ ...inWorktree, ids: z.array(z.string()) }),
		result: z.object({ text: z.string() }),
	},
	// Posts the picked annotations as one review on the host.
	"review.publish": {
		params: z.object({
			...inWorktree,
			ids: z.array(z.string()),
			verdict: publishVerdict,
			body: z.string(),
		}),
		// The verdict the host recorded, which can be less than the one asked.
		result: z.object({ url: z.string(), verdict: publishVerdict }),
	},
	// Replies in a reviewer's thread on the host.
	"review.replyToHost": {
		params: z.object({
			...inWorktree,
			id: z.string(),
			text: z.string().trim().min(1),
		}),
		result: done,
	},
	// Asks the review's agent to draft a reply or fix for each reviewer thread.
	"review.draftReplies": {
		params: z.object({ ...inWorktree, ids }),
		result: done,
	},
	// Discards an agent-drafted reply or fix on a reviewer's thread.
	"review.clearDraft": {
		params: z.object({ ...inWorktree, id: z.string() }),
		result: done,
	},
	// Starts an independent second opinion with another agent.
	"review.secondOpinion": {
		params: z.object({
			...inWorktree,
			provider: z.string().min(1),
			skill: z.boolean(),
			config: z
				.object({ id: z.string().min(1), value: z.string().min(1) })
				.optional(),
		}),
		result: done,
	},
	// Reads the reviewers' comments on the request again.
	"review.syncComments": { params: z.object(inWorktree), result: done },
};

export const reviewEvents = {
	"review.changed": z.object({ ...inWorktree, review: reviewView.nullable() }),
};

export type ReviewReference = z.infer<typeof reviewReference>;
export type ReviewVerdict = z.infer<typeof reviewVerdict>;
export type ReviewSummary = z.infer<typeof reviewSummary>;
export type ReadingOrderRisk = z.infer<typeof readingOrderRisk>;
export type ReadingOrderEntry = z.infer<typeof readingOrderEntry>;
export type ReviewRequest = z.infer<typeof reviewRequest>;
export type Review = z.infer<typeof review>;
export type ReviewView = z.infer<typeof reviewView>;
export type ReviewStart = z.infer<typeof reviewStart>;
export type PublishVerdict = z.infer<typeof publishVerdict>;
export type PublishPlan = z.infer<typeof publishPlan>;
