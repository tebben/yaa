import {
	annotationRef,
	findingAxis,
	findingEvidence,
	findingWeight,
} from "@yaa/contracts/annotations";
import { readingOrderEntry, reviewVerdict } from "@yaa/contracts/review";
import { verdictTitle } from "@yaa/contracts/review-report";
import * as z from "zod";
import { type ToolPart, text } from "../agent-tools/yaa-tools.ts";
import { reviewFacts } from "./review-messages.ts";
import type { Reviews } from "./reviews.ts";

const INSTRUCTIONS =
	"While the worktree has a review, the review_ tools read it and write its findings, replies and summary. Use them instead of writing findings in the chat. They never post to the host or change files.";

const anchor = {
	path: z
		.string()
		.optional()
		.describe(
			"The file, relative to the worktree's root. Leave it out for a finding on the whole change.",
		),
	startLine: z
		.number()
		.int()
		.positive()
		.optional()
		.describe("The first line, from 1. Leave it out for the whole file."),
	endLine: z.number().int().positive().optional().describe("The last line"),
	side: z
		.enum(["new", "base"])
		.default("new")
		.describe(
			"new: the worktree's file as it is now. base: the file at the review's base, for removed lines.",
		),
};

// The review tools of a worktree that has a review
// (docs/spec/14-review.md, Tools the agent gets).
export const reviewTools = (reviews: Reviews): ToolPart => ({
	instructions: INSTRUCTIONS,
	register(server, { worktree, sessionId: chat }) {
		if (!reviews.has(worktree)) return;
		const { tools } = reviews;
		const done = (what: string) => text(what);
		// A refused call goes back to the agent as the tool's error, and to
		// the log, since a finding that stays as it was is hard to see.
		const logged =
			<Input, Result>(tool: string, run: (input: Input) => Promise<Result>) =>
			async (input: Input) => {
				try {
					return await run(input);
				} catch (error) {
					reviews.toolFailed(worktree, tool, error);
					throw error;
				}
			};

		server.registerTool(
			"review_context",
			{
				description:
					"The review: its base, the diff command, the commits, what the change is checked against, the summary, and every finding and comment with its id, thread and state.",
				inputSchema: z.object({}),
				annotations: { readOnlyHint: true },
			},
			async () => {
				const { review, facts } = await tools.context(worktree);
				const summary =
					review.summary === undefined
						? "Summary: not set yet."
						: `Summary (${verdictTitle[review.summary.verdict]}): ${review.summary.text}`;
				return text(`${reviewFacts(facts)}\n\n${summary}`);
			},
		);

		server.registerTool(
			"review_add_finding",
			{
				description:
					"Adds a finding to the review. Anchor it to lines where it is about lines; a path alone is the whole file, and no path the whole change.",
				inputSchema: z.object({
					axis: findingAxis.describe(
						"spec: against what the change was meant to do. standards: the repository's rules and the baseline smells. correctness: bugs.",
					),
					weight: findingWeight.describe(
						"must: a bug, a broken rule or a missing requirement. could: a judgement call.",
					),
					title: z.string().min(1).describe("One line"),
					body: z
						.string()
						.min(1)
						.describe(
							"Markdown: what is wrong and why; for spec, quote the line of the reference; for standards, name the file and rule.",
						),
					...anchor,
					suggestion: z
						.string()
						.optional()
						.describe("The lines that replace the anchored lines"),
					evidence: findingEvidence
						.optional()
						.describe(
							"Reproducible proof, such as a failing test or check command and its output.",
						),
				}),
			},
			logged("review_add_finding", async (input) => {
				const added = await tools.addFinding(worktree, chat, input);
				return done(`Added finding ${annotationRef(added)}.`);
			}),
		);

		server.registerTool(
			"review_update_finding",
			{
				description:
					"Changes one of your own findings, resolves a finding or comment that is fixed, or withdraws one of your own findings, with an optional note in its thread.",
				inputSchema: z.object({
					id: z.string().min(1),
					title: z.string().min(1).optional(),
					body: z.string().min(1).optional(),
					weight: findingWeight.optional(),
					suggestion: z.string().optional(),
					evidence: findingEvidence
						.optional()
						.describe(
							"Verification evidence, such as a test or check that now passes.",
						),
					state: z.enum(["resolved", "withdrawn"]).optional(),
					note: z.string().min(1).optional(),
				}),
			},
			logged("review_update_finding", async (update) => {
				await tools.updateFinding(worktree, chat, update);
				return done(`Updated ${update.id}.`);
			}),
		);

		server.registerTool(
			"review_reply",
			{
				description:
					"Replies in the thread of a finding or comment, anyone's, such as to answer the user's question about it.",
				inputSchema: z.object({
					id: z.string().min(1),
					text: z.string().min(1),
				}),
			},
			logged("review_reply", async ({ id, text: reply }) => {
				await tools.reply(worktree, chat, id, reply);
				return done(`Replied on ${id}.`);
			}),
		);

		server.registerTool(
			"review_set_summary",
			{
				description:
					"Sets the review's summary: a verdict and a paragraph. Name the spec you used when you found it yourself.",
				inputSchema: z.object({
					verdict: reviewVerdict,
					text: z.string().min(1),
					found: z
						.string()
						.optional()
						.describe(
							"The spec you found yourself, such as a file or an issue key",
						),
				}),
			},
			async ({ verdict, text: paragraph, found }) => {
				tools.setSummary(worktree, chat, {
					verdict,
					text: paragraph,
					...(found === undefined ? {} : { found }),
				});
				return done("Summary set.");
			},
		);

		server.registerTool(
			"review_suggest_publish",
			{
				description:
					"Marks findings as worth posting to the change request. The user decides and posts; nothing is posted now.",
				inputSchema: z.object({ ids: z.array(z.string().min(1)).min(1) }),
			},
			async ({ ids }) => {
				await tools.suggestPublish(worktree, ids);
				return done(`Suggested ${ids.length} to publish.`);
			},
		);

		server.registerTool(
			"review_set_reading_order",
			{
				description:
					"Sets a suggested reading order through the changed files for a human reviewer, riskiest first, with one line on what each file does.",
				inputSchema: z.object({
					files: z.array(readingOrderEntry),
				}),
			},
			async ({ files }) => {
				tools.setReadingOrder(worktree, files);
				return done(`Reading order set (${files.length} files).`);
			},
		);

		server.registerTool(
			"review_draft_reply",
			{
				description:
					"Drafts a reply or a fix for a reviewer's comment thread. Nothing is posted or changed until the user approves the draft.",
				inputSchema: z.object({
					id: z.string().min(1),
					kind: z.enum(["reply", "fix"]),
					text: z.string().min(1),
				}),
			},
			logged("review_draft_reply", async ({ id, kind, text: draftText }) => {
				await tools.draftReply(worktree, id, kind, draftText);
				return done(`Drafted ${kind} on ${id}.`);
			}),
		);
	},
});
