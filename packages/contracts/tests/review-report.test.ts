import { describe, expect, it } from "vitest";
import type { Annotation } from "../annotations.ts";
import type { Review } from "../review.ts";
import { publishBody, reviewReport } from "../review-report.ts";

const review: Review = {
	worktree: "w",
	base: { target: "main", ref: "origin/main", commit: "abcdef1234" },
	references: [{ kind: "issue", key: "PROJ-1", title: "Search", url: "u" }],
	request: null,
	own: true,
	chat: "c",
	agent: "Claude",
	summary: { verdict: "needsChanges", text: "One requirement is missing." },
	startedAt: 0,
};

const finding = (extra: Partial<Annotation>): Annotation => ({
	id: "1",
	anchor: {
		scope: "lines",
		path: "src/a.ts",
		source: "worktree",
		startLine: 3,
		endLine: 4,
		snippet: { before: [], lines: ["a", "b"], after: [] },
	},
	author: { kind: "agent", name: "Claude" },
	title: "Title",
	text: "Body",
	state: "open",
	stale: false,
	replies: [],
	pick: "no",
	unread: false,
	at: 0,
	...extra,
});

describe("the review report", () => {
	it("lists the findings by axis, Must before Could, with their threads", () => {
		const report = reviewReport(review, [
			finding({
				id: "c",
				title: "Could do",
				finding: { axis: "standards", weight: "could" },
				at: 1,
			}),
			finding({
				id: "m",
				title: "Must do",
				finding: { axis: "standards", weight: "must", suggestion: "x" },
				state: "dismissed",
				reason: "Later",
				at: 2,
				replies: [{ id: "r", author: { kind: "you" }, text: "Why?", at: 3 }],
			}),
			finding({
				id: "q",
				author: { kind: "you" },
				title: undefined,
				text: "A question",
			}),
		]);
		expect(report).toContain("Checked against: PROJ-1 Search");
		expect(report).toContain("Verdict: Needs changes");
		expect(report).toContain("1 open of 2 findings");
		expect(report.indexOf("**Must** Must do")).toBeLessThan(
			report.indexOf("Could do"),
		);
		expect(report).toContain("`src/a.ts:3–4` · dismissed: Later");
		expect(report).toContain("**You:**\n> Why?");
		expect(report).toContain("## Questions and notes\n\n### A question");
		expect(report).not.toContain("## Spec");
	});

	it("says when the agent found the spec, or reviewed without one", () => {
		const without = { ...review, references: [] };
		expect(reviewReport(without, [])).toContain(
			"No spec: reviewed on Standards and Correctness",
		);
		expect(
			reviewReport(
				{
					...without,
					summary: { verdict: "looksGood", text: "Fine", found: "docs/a.md" },
				},
				[],
			),
		).toContain("Spec: docs/a.md, found by the agent");
	});

	it("proposes the summary and the findings that cannot go inline as the body", () => {
		expect(
			publishBody(review, [
				finding({ anchor: { scope: "change" }, title: "Tests", text: "None" }),
			]),
		).toBe("One requirement is missing.\n\n- **Tests**\n  None");
	});

	it("includes reproducible evidence in the report", () => {
		const report = reviewReport(review, [
			finding({
				id: "e",
				title: "Throws on empty input",
				finding: {
					axis: "correctness",
					weight: "must",
					evidence: {
						command: "pnpm test search.test.ts",
						output: "AssertionError: expected [] to equal ['a']",
						passed: false,
					},
				},
			}),
		]);
		expect(report).toContain("Reproduced (`pnpm test search.test.ts`):");
		expect(report).toContain("AssertionError: expected [] to equal ['a']");
	});

	it("includes the reading order in the report", () => {
		const report = reviewReport(
			{
				...review,
				readingOrder: [
					{ path: "src/auth.ts", risk: "high", summary: "Token validation." },
					{ path: "src/ui.ts", risk: "low", summary: "Label copy." },
				],
			},
			[],
		);
		expect(report).toContain("## Reading order");
		expect(report).toContain("1. **High** `src/auth.ts` — Token validation.");
		expect(report).toContain("2. **Low** `src/ui.ts` — Label copy.");
	});

	it("marks findings agreed by a second opinion and shows its summary", () => {
		const report = reviewReport(
			{
				...review,
				secondOpinion: {
					chat: "c2",
					agent: "Copilot",
					summary: { verdict: "needsChanges", text: "Same bug confirmed." },
				},
			},
			[
				finding({
					id: "a",
					title: "Race condition",
					finding: {
						axis: "correctness",
						weight: "must",
						agreedBy: ["Copilot"],
					},
				}),
			],
		);
		expect(report).toContain("Second opinion (Copilot): Needs changes");
		expect(report).toContain(
			"**Second opinion (Copilot):** Same bug confirmed.",
		);
		expect(report).toContain("`src/a.ts:3–4` · agreed by Copilot");
	});
});
