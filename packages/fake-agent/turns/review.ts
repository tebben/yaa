import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type {
	ToolCall,
	TurnContext,
	TurnScript,
	TurnStep,
} from "../lib/turn-script.ts";

const say = (after: number, value: string): TurnStep => ({
	after,
	update: {
		sessionUpdate: "agent_message_chunk",
		content: { type: "text", text: value },
	},
});

// The ids of the findings a review message lists, as `[id]`.
const listedIds = (prompt: string) =>
	[...prompt.matchAll(/^\[([^\]\s]+)\]/gm)].flatMap(([, id]) =>
		id === undefined ? [] : [id],
	);

// The files the branch changed since the review's base that are still there.
const changedFiles = ({ prompt, cwd }: TurnContext) => {
	const base = /^Base: .* at ([0-9a-f]+)\./m.exec(prompt)?.[1];
	if (base === undefined) return [];
	return execFileSync("git", ["diff", "--name-only", "--diff-filter=d", base], {
		cwd,
		encoding: "utf8",
	})
		.split("\n")
		.filter((path) => path !== "");
};

const SPEC_TITLE = "The reference's last point is not done";

// Findings on what the branch changed: the first line of its first file,
// the whole second file and the whole change, one on each axis, with the
// order to read the files in. A review that already has findings, as when
// it is run again with nothing changed, adds none.
const findings = (context: TurnContext): ToolCall[] => {
	if (context.prompt.includes("do not report these again")) {
		return [
			{
				name: "review_set_summary",
				args: {
					verdict: "needsDiscussion",
					text: "Read it all again: nothing new, and what was found still stands.",
				},
			},
		];
	}
	const files = changedFiles(context);
	const [first, second] = files;
	const firstLine =
		first === undefined
			? undefined
			: readFileSync(join(context.cwd, first), "utf8").split("\n")[0];
	return [
		{
			name: "review_add_finding",
			args: {
				axis: "spec",
				weight: "must",
				title: SPEC_TITLE,
				body: "> Each change says what it is for.\n\nThe branch does not say it anywhere yet.",
			},
		},
		...(first === undefined || firstLine === undefined
			? []
			: [
					{
						name: "review_add_finding",
						args: {
							axis: "standards",
							weight: "could",
							title: "Say why at the top",
							body: `The first line of ${first} does not say what the file is for.`,
							path: first,
							startLine: 1,
							...(first.endsWith(".ts")
								? { suggestion: `// What this file is for.\n${firstLine}` }
								: {}),
						},
					},
				]),
		...(second === undefined
			? []
			: [
					{
						name: "review_add_finding",
						args: {
							axis: "correctness",
							weight: "must",
							title: "Nothing tests this file",
							body: `No test covers the change to ${second}.`,
							path: second,
						},
					},
				]),
		...(files.length === 0
			? []
			: [
					{
						name: "review_set_reading_order",
						args: {
							files: files.toReversed().map((path, index) => ({
								path,
								risk: (["high", "medium", "low"] as const)[Math.min(index, 2)],
								summary:
									index === 0
										? "Where the behaviour changes; read this first."
										: "Follows from the first file.",
							})),
						},
					},
				]),
		{
			name: "review_set_summary",
			args: {
				verdict: "needsChanges",
				text: "The change does what it says, but leaves one point of the reference open and adds no tests.",
			},
		},
	];
};

// What Start review asks: findings on the three axes, and a summary.
export const reviewTurn: TurnScript = {
	name: "review",
	description: "Review the branch with the review tools",
	matches: (prompt) =>
		prompt.includes("review_add_finding") &&
		prompt.includes("review_set_summary") &&
		!prompt.startsWith("Review the branch again"),
	steps: [
		say(200, "Reading the diff and the reference. "),
		{ after: 200, tools: findings },
		say(200, "Findings: spec 1, standards 1, correctness 1."),
	],
	stop: { reason: "end_turn" },
};

// Re-review: the first open finding is fixed now.
export const rereviewTurn: TurnScript = {
	name: "rereview",
	description: "Review the branch again with the review tools",
	matches: (prompt) => prompt.startsWith("Review the branch again"),
	steps: [
		{
			after: 200,
			tools: ({ prompt }) => [
				...listedIds(prompt)
					.slice(0, 1)
					.map((id) => ({
						name: "review_update_finding",
						args: { id, state: "resolved", note: "Fixed now." },
					})),
				{
					name: "review_set_summary",
					args: {
						verdict: "needsDiscussion",
						text: "One finding is fixed; the rest still stand.",
					},
				},
			],
		},
		say(200, "Resolved what is fixed."),
	],
	stop: { reason: "end_turn" },
};

// A question about a finding, answered in its thread.
export const reviewAskTurn: TurnScript = {
	name: "review-ask",
	description: "Answer a question about a finding",
	matches: (prompt) => prompt.startsWith("A question about ["),
	steps: [
		{
			after: 200,
			tools: ({ prompt }) => {
				const id = /^A question about \[([^\]]+)\]/.exec(prompt)?.[1];
				return id === undefined
					? []
					: [
							{
								name: "review_reply",
								args: {
									id,
									text: "Because the reference asks for it, in its last point.",
								},
							},
						];
			},
		},
		say(100, "Answered in the thread."),
	],
	stop: { reason: "end_turn" },
};

// Fixing findings: edits the code and leaves resolution to the verification
// pass that follows.
export const reviewFixTurn: TurnScript = {
	name: "review-fix",
	description: "Fix review findings",
	matches: (prompt) => prompt.startsWith("Fix these review findings"),
	steps: [say(200, "Applied the fixes.")],
	stop: { reason: "end_turn" },
};

// The findings a verification already left open once, by id.
const doubted = new Set<string>();

// Verifying fixed findings: resolves each with passing evidence, but the
// spec finding only the second time it is asked, as an agent that finds a
// fix not whole does.
export const reviewVerifyTurn: TurnScript = {
	name: "review-verify",
	description: "Verify fixed review findings",
	matches: (prompt) => prompt.startsWith("Verify just these findings"),
	steps: [
		{
			after: 200,
			tools: ({ prompt }) =>
				prompt
					.split("\n\n")
					.flatMap((block) => {
						const [id] = listedIds(block);
						return id === undefined ? [] : [{ id, block }];
					})
					.map(({ id, block }) => {
						if (block.includes(SPEC_TITLE) && !doubted.has(id)) {
							doubted.add(id);
							return {
								name: "review_reply",
								args: {
									id,
									text: "Not whole yet: the branch still does not say what the change is for.",
								},
							};
						}
						return {
							name: "review_update_finding",
							args: {
								id,
								state: "resolved",
								note: "Verified after fix.",
								evidence: {
									command: "pnpm test",
									output: "All checks passed.",
									passed: true,
								},
							},
						};
					}),
		},
		say(100, "Verified the fixes."),
	],
	stop: { reason: "end_turn" },
};
