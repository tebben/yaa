import { describe, expect, it } from "vitest";
import {
	adfToPlainText,
	buildJql,
	normalizeSiteUrl,
	parseJiraError,
	parseJiraIssueDetail,
	plainTextToAdf,
	resolveJiraKey,
	summarizeJiraStatuses,
} from "../parsers.ts";

describe("jira parsers", () => {
	it("normalizes HTTPS site URLs and resolves ticket keys", () => {
		expect(normalizeSiteUrl(" https://example.atlassian.net/jira/ ")).toBe(
			"https://example.atlassian.net",
		);
		expect(() => normalizeSiteUrl("http://example.atlassian.net")).toThrow(
			"https://",
		);

		expect(resolveJiraKey("proj-42", "")).toBe("PROJ-42");
		expect(resolveJiraKey("42", "PROJ")).toBe("PROJ-42");
		expect(resolveJiraKey("42", "PROJ-")).toBe("PROJ-42");
		expect(() => resolveJiraKey("42", "")).toThrow("prefix");
	});

	it("builds JQL from project keys, parent, filters and JQL override", () => {
		expect(
			buildJql({
				projectKeys: ["proj", "ops"],
				parent: "proj-1",
				query: "login",
				assignee: "@me",
				issueType: "Bug",
				sprint: "Sprint 5",
			}),
		).toBe(
			'project in ("PROJ", "OPS") AND parent = "PROJ-1" AND summary ~ "login" AND assignee = currentUser() AND issuetype = "Bug" AND sprint = "Sprint 5" ORDER BY updated DESC',
		);

		expect(
			buildJql({
				projectKeys: ["IGNORED"],
				jql: "labels = urgent ORDER BY priority DESC",
				query: "PROJ-9",
			}),
		).toBe(
			'(labels = urgent) AND (key = "PROJ-9" OR summary ~ "PROJ-9") ORDER BY priority DESC',
		);
	});

	it("converts ADF to plain text and plain text to ADF", () => {
		const adf = {
			type: "doc",
			version: 1,
			content: [
				{
					type: "paragraph",
					content: [
						{ type: "text", text: "Hello " },
						{ type: "mention", attrs: { text: "@Alice" } },
					],
				},
				{
					type: "bulletList",
					content: [
						{
							type: "listItem",
							content: [
								{
									type: "paragraph",
									content: [{ type: "text", text: "First item" }],
								},
							],
						},
					],
				},
			],
		};
		expect(adfToPlainText(adf)).toBe("Hello @Alice\n- First item");
		expect(plainTextToAdf("Line one\nLine two")).toEqual({
			type: "doc",
			version: 1,
			content: [
				{
					type: "paragraph",
					content: [
						{ type: "text", text: "Line one" },
						{ type: "hardBreak" },
						{ type: "text", text: "Line two" },
					],
				},
			],
		});
	});

	it("parses Jira issue detail, status counts and HTTP errors", () => {
		const detail = parseJiraIssueDetail(
			{
				key: "PROJ-12",
				fields: {
					summary: "Add connectors",
					description: {
						type: "doc",
						version: 1,
						content: [
							{
								type: "paragraph",
								content: [{ type: "text", text: "Read-only ADF" }],
							},
						],
					},
					status: {
						name: "In Progress",
						statusCategory: { key: "indeterminate" },
					},
					assignee: { accountId: "acc-1", displayName: "Alice" },
					reporter: { accountId: "acc-2", displayName: "Bob" },
					issuetype: { name: "Task" },
					priority: { name: "High" },
					labels: ["m4"],
					customfield_10020: [{ name: "Sprint 10", state: "active" }],
					comment: {
						comments: [
							{
								id: "100",
								author: { displayName: "Bob" },
								body: {
									type: "doc",
									version: 1,
									content: [
										{
											type: "paragraph",
											content: [{ type: "text", text: "Looks good" }],
										},
									],
								},
								created: "2026-12-01T10:00:00Z",
							},
						],
					},
					created: "2026-12-01T08:00:00Z",
					updated: "2026-12-01T10:00:00Z",
				},
				transitions: [
					{
						id: "31",
						name: "Done",
						to: { name: "Done", statusCategory: { key: "done" } },
					},
				],
			},
			"https://example.atlassian.net",
		);
		expect(detail.plainDescription).toBe("Read-only ADF");
		expect(detail.sprint).toBe("Sprint 10");
		expect(detail.stateCategory).toBe("in-progress");
		expect(detail.comments[0]?.body).toBe("Looks good");
		expect(detail.transitions[0]?.toCategory).toBe("done");

		expect(summarizeJiraStatuses([detail])).toEqual([
			{ name: "In Progress", category: "in-progress", count: 1 },
		]);

		const rateErr = parseJiraError(429, '{"message":"Rate limited"}', "15");
		expect(rateErr.kind).toBe("rate-limit");
		expect(rateErr.retryAfterMs).toBe(15_000);
		expect(parseJiraError(401, '{"errorMessages":["Unauthorized"]}').kind).toBe(
			"auth",
		);
	});
});
