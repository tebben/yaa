import type { IssueDetail } from "@yaa/contracts/issue-tracker";
import { sourceFilter } from "@yaa/contracts/kb";
import { pluginManifest } from "@yaa/contracts/plugin-manifest";
import type { ChangeRequest } from "@yaa/contracts/source-control";
import {
	changedRequests,
	contributionsOf,
	issueItem,
	keeps,
	requestItem,
	spacesFor,
	startOf,
} from "@yaa/core/kb";
import { describe, expect, it } from "vitest";

const issue: IssueDetail = {
	key: "12",
	title: "Login fails",
	description: "The login page fails on Safari.",
	state: "open",
	assignee: "bo",
	author: "ann",
	labels: ["bug"],
	url: "https://example.test/issues/12",
	comments: [
		{
			id: "c1",
			author: "bo",
			body: "Seen it too.",
			createdAt: Date.UTC(2026, 0, 2),
		},
	],
	createdAt: Date.UTC(2026, 0, 1),
	updatedAt: Date.UTC(2026, 0, 2),
};

const request = (number: number, updatedAt: number): ChangeRequest => ({
	number,
	title: `Request ${number}`,
	description: "Adds caching.",
	state: "open",
	url: `https://example.test/pull/${number}`,
	author: "ann",
	sourceBranch: "cache",
	targetBranch: "main",
	fetchRef: `pull/${number}/head`,
	headSha: "abc",
	reviewState: "none",
	mergeability: "mergeable",
	canMerge: true,
	checks: [],
	createdAt: 1,
	updatedAt,
});

describe("knowledge base source items", () => {
	it("keeps an issue's text and comments as Markdown, and its state and labels as details beside it", () => {
		const item = issueItem(issue, sourceFilter.parse({}));
		expect(item).toMatchObject({
			key: "12",
			title: "#12 Login fails",
			url: issue.url,
			author: "ann",
			changedAt: issue.updatedAt,
			tags: ["bug"],
			details: [
				["State", "open"],
				["Opened by", "ann"],
				["Assigned to", "bo"],
				["Labels", "bug"],
			],
		});
		expect(item.content).toEqual({
			type: "markdown",
			text: "# #12 Login fails\n\nThe login page fails on Safari.\n\n## Comments\n\n### bo, 2026-01-02\n\nSeen it too.",
		});
		const bare = issueItem(
			issue,
			sourceFilter.parse({ comments: false, labelsAsTags: false }),
		);
		expect(bare.tags).toEqual([]);
		expect(bare.content).toEqual({
			type: "markdown",
			text: "# #12 Login fails\n\nThe login page fails on Safari.",
		});
	});

	it("keeps what a source's filter asks for: its states, and what changed in its last days", () => {
		const day = 24 * 60 * 60_000;
		const now = 100 * day;
		const recentOpen = sourceFilter.parse({ states: ["open"], sinceDays: 30 });
		expect(keeps(recentOpen, "open", now - 2 * day, now)).toBe(true);
		expect(keeps(recentOpen, "merged", now - 2 * day, now)).toBe(false);
		expect(keeps(recentOpen, "open", now - 40 * day, now)).toBe(false);
		expect(keeps(sourceFilter.parse({}), "closed", 0, now)).toBe(true);
		expect(startOf(recentOpen, null, now)).toBe(70 * day);
		expect(startOf(recentOpen, 80 * day, now)).toBe(80 * day);
		expect(startOf(sourceFilter.parse({}), null, now)).toBeNull();
	});

	it("keeps a change request with its review threads, and pages the changed ones oldest first", () => {
		const item = requestItem(
			request(7, 5),
			[
				{
					id: "1",
					threadId: "t1",
					author: "bo",
					body: "Why a map?",
					path: "src/cache.ts",
					side: "new",
					startLine: 3,
					endLine: 3,
					resolved: true,
					createdAt: Date.UTC(2026, 0, 3),
				},
			],
			{ singular: "pull request", plural: "pull requests", short: "PR" },
		);
		expect(item.title).toBe("PR 7 Request 7");
		expect(item.details).toEqual([
			["State", "open"],
			["By", "ann"],
			["From", "cache"],
			["Into", "main"],
		]);
		expect(item.content.type === "markdown" && item.content.text).not.toContain(
			"State",
		);
		expect(item.content.type === "markdown" && item.content.text).toContain(
			"### src/cache.ts, line 3 (resolved)\n\nbo, 2026-01-03:\n\n> Why a map?",
		);
		const page = changedRequests(
			[request(1, 30), request(2, 10), request(3, 20)],
			15,
			1,
		);
		expect(page.requests.map((r) => r.number)).toEqual([3]);
		expect(page.more).toBe(true);
	});

	it("makes a plugin's spaces and gathers what plugins contribute", () => {
		const wiki = pluginManifest.parse({
			id: "wiki",
			version: "1.0.0",
			contributes: {
				kbSpaces: [{ name: "pages", title: "Wiki pages", privacy: "agents" }],
				kbExtractors: [
					{ id: "wiki.docx", title: "Word", extensions: [".docx"] },
				],
				kbOcrEngines: [{ id: "wiki.ocr", title: "OCR", local: true }],
				kbSources: [{ id: "wiki.pages", title: "Wiki" }],
			},
		});
		expect(spacesFor([], [wiki]).at(-1)).toEqual({
			id: "plugin:wiki/pages",
			kind: "plugin",
			name: "Wiki pages",
			privacy: "agents",
		});
		expect(contributionsOf([wiki])).toEqual({
			extractors: [{ id: "wiki.docx", title: "Word", extensions: [".docx"] }],
			ocrEngines: [{ id: "wiki.ocr", title: "OCR", local: true }],
			sources: [{ id: "wiki.pages", title: "Wiki" }],
		});
	});
});
