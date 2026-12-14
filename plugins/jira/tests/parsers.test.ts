import { describe, expect, it } from "vitest";
import {
	adfToMarkdown,
	assignedJql,
	buildJql,
	normalizeSiteUrl,
	openJql,
	parseJiraError,
	parseJiraIssueDetail,
	parseJiraPriorities,
	plainTextToAdf,
	resolveJiraKey,
	transitionTo,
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
		expect(() => resolveJiraKey("42", "")).toThrow("PROJ-123");
	});

	it("builds JQL from project keys and parent, or takes the JQL as written", () => {
		expect(buildJql({ projectKeys: ["proj", "ops"], parent: "proj-1" })).toBe(
			'project in ("PROJ", "OPS") AND parent = "PROJ-1" ORDER BY updated DESC',
		);
		expect(buildJql({ parent: "proj-1" })).toBe(
			'parent = "PROJ-1" ORDER BY updated DESC',
		);
		expect(
			buildJql({
				projectKeys: ["IGNORED"],
				jql: "labels = urgent ORDER BY priority DESC",
			}),
		).toBe("labels = urgent ORDER BY priority DESC");
		expect(buildJql({ projectKeys: [" "], jql: "  " })).toBeUndefined();
	});

	it("converts ADF to markdown, and plain text to ADF", () => {
		const text = (value: string, ...marks: string[]) => ({
			type: "text",
			text: value,
			...(marks.length === 0 ? {} : { marks: marks.map((type) => ({ type })) }),
		});
		const paragraph = (...content: unknown[]) => ({
			type: "paragraph",
			content,
		});
		const adf = {
			type: "doc",
			version: 1,
			content: [
				{
					type: "heading",
					attrs: { level: 2 },
					content: [text("Goal")],
				},
				paragraph(
					text("Hello "),
					{ type: "mention", attrs: { text: "@Alice" } },
					text(", see "),
					text("this", "strong"),
					text(" and "),
					{
						type: "text",
						text: "docs",
						marks: [{ type: "link", attrs: { href: "https://example.com" } }],
					},
				),
				{
					type: "bulletList",
					content: [
						{ type: "listItem", content: [paragraph(text("First item"))] },
						{
							type: "listItem",
							content: [
								paragraph(text("Second")),
								{
									type: "orderedList",
									content: [
										{ type: "listItem", content: [paragraph(text("Nested"))] },
									],
								},
							],
						},
					],
				},
				{
					type: "codeBlock",
					attrs: { language: "ts" },
					content: [text("const a = 1;")],
				},
				{ type: "blockquote", content: [paragraph(text("Quoted"))] },
				{
					type: "table",
					content: [
						{
							type: "tableRow",
							content: [
								{ type: "tableHeader", content: [paragraph(text("A"))] },
								{ type: "tableHeader", content: [paragraph(text("B"))] },
							],
						},
						{
							type: "tableRow",
							content: [
								{ type: "tableCell", content: [paragraph(text("1"))] },
								{ type: "tableCell", content: [paragraph(text("2"))] },
							],
						},
					],
				},
			],
		};
		expect(adfToMarkdown(adf)).toBe(
			[
				"## Goal",
				"Hello @Alice, see **this** and [docs](https://example.com)",
				"- First item\n- Second\n  1. Nested",
				"```ts\nconst a = 1;\n```",
				"> Quoted",
				"| A | B |\n| --- | --- |\n| 1 | 2 |",
			].join("\n\n"),
		);
		expect(adfToMarkdown(null)).toBe("");
		expect(adfToMarkdown({ nothing: true })).toBe("");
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
		expect(detail.description).toBe("Read-only ADF");
		expect(detail.sprint).toBe("Sprint 10");
		expect(detail.stateCategory).toBe("in-progress");
		expect(detail.comments[0]?.body).toBe("Looks good");
		expect(detail.transitions[0]?.toCategory).toBe("done");

		const rateErr = parseJiraError(429, '{"message":"Rate limited"}', "15");
		expect(rateErr.kind).toBe("rate-limit");
		expect(rateErr.retryAfterMs).toBe(15_000);
		expect(parseJiraError(401, '{"errorMessages":["Unauthorized"]}').kind).toBe(
			"auth",
		);
	});

	it("reads the priorities the edit screen allows, none without the field", () => {
		expect(
			parseJiraPriorities({
				fields: {
					priority: {
						allowedValues: [{ id: "1", name: "High" }, { name: "Low" }],
					},
				},
			}),
		).toEqual(["High", "Low"]);
		expect(parseJiraPriorities({ fields: {} })).toEqual([]);
	});
});

describe("workflow requests", () => {
	it("asks for the scope's open tickets assigned to the user", () => {
		expect(assignedJql({ projectKeys: ["app"] })).toBe(
			'(project in ("APP")) AND assignee = currentUser() AND statusCategory != Done ORDER BY created DESC',
		);
		expect(assignedJql({})).toBeUndefined();
	});

	it("counts the scope's open tickets", () => {
		expect(openJql({ projectKeys: ["app"], parent: "app-12" })).toBe(
			'(project in ("APP") AND parent = "APP-12") AND statusCategory != Done',
		);
		expect(openJql({ jql: "project = WEB ORDER BY rank" })).toBe(
			"(project = WEB) AND statusCategory != Done",
		);
		expect(openJql({})).toBeUndefined();
	});

	it("moves to a status by where a transition leads, then by its name", () => {
		const transitions = [
			{ id: "1", name: "Start work", toStatus: "In Progress" },
			{ id: "2", name: "Done", toStatus: "Closed" },
		];
		expect(transitionTo(transitions, "in progress")?.id).toBe("1");
		expect(transitionTo(transitions, "done")?.id).toBe("2");
		expect(transitionTo(transitions, "Blocked")).toBeUndefined();
	});
});
