import { describe, expect, it } from "vitest";
import {
	adfToMarkdown,
	chosenType,
	creatableTypes,
	jiraCreateFields,
	jiraCreatePayload,
	markdownToAdf,
	parentJql,
	parentTypeNames,
	parseJiraFieldMeta,
	parseJiraIssueTypes,
	similarJql,
} from "../parsers.ts";

describe("markdownToAdf", () => {
	it("converts headings, paragraphs, marks and links", () => {
		expect(
			markdownToAdf(
				"## Problem\nSnap **only** to *vertices* in `snap()`; see [#204](https://x.test/204).\nNext line",
			),
		).toEqual({
			type: "doc",
			version: 1,
			content: [
				{
					type: "heading",
					attrs: { level: 2 },
					content: [{ type: "text", text: "Problem" }],
				},
				{
					type: "paragraph",
					content: [
						{ type: "text", text: "Snap " },
						{ type: "text", text: "only", marks: [{ type: "strong" }] },
						{ type: "text", text: " to " },
						{ type: "text", text: "vertices", marks: [{ type: "em" }] },
						{ type: "text", text: " in " },
						{ type: "text", text: "snap()", marks: [{ type: "code" }] },
						{ type: "text", text: "; see " },
						{
							type: "text",
							text: "#204",
							marks: [{ type: "link", attrs: { href: "https://x.test/204" } }],
						},
						{ type: "text", text: "." },
						{ type: "hardBreak" },
						{ type: "text", text: "Next line" },
					],
				},
			],
		});
	});

	it("turns a checklist into a task list and keeps nested lists", () => {
		const doc = markdownToAdf(
			"- [ ] start mid-edge\n- [x] vertices win\n\n1. one\n2. two\n   - nested",
		);
		expect(doc.content?.[0]).toEqual({
			type: "taskList",
			attrs: { localId: "task-1" },
			content: [
				{
					type: "taskItem",
					attrs: { localId: "task-2", state: "TODO" },
					content: [{ type: "text", text: "start mid-edge" }],
				},
				{
					type: "taskItem",
					attrs: { localId: "task-3", state: "DONE" },
					content: [{ type: "text", text: "vertices win" }],
				},
			],
		});
		expect(adfToMarkdown(doc)).toBe(
			"- [ ] start mid-edge\n- [x] vertices win\n\n1. one\n2. two\n   - nested",
		);
	});

	it("keeps code blocks, quotes and tables, and gives an empty body a paragraph", () => {
		const doc = markdownToAdf(
			"```ts\nconst a = 1;\n```\n\n> quoted\n\n| a | b |\n| - | - |\n| 1 | 2 |",
		);
		expect(doc.content?.map(({ type }) => type)).toEqual([
			"codeBlock",
			"blockquote",
			"table",
		]);
		expect(doc.content?.[0]).toEqual({
			type: "codeBlock",
			attrs: { language: "ts" },
			content: [{ type: "text", text: "const a = 1;" }],
		});
		expect(adfToMarkdown(doc)).toBe(
			"```ts\nconst a = 1;\n```\n\n> quoted\n\n| a | b |\n| --- | --- |\n| 1 | 2 |",
		);
		expect(markdownToAdf("  ")).toEqual({
			type: "doc",
			version: 1,
			content: [{ type: "paragraph", content: [] }],
		});
	});
});

const types = parseJiraIssueTypes({
	issueTypes: [
		{ id: "1", name: "Epic", subtask: false, hierarchyLevel: 1 },
		{ id: "2", name: "Story", subtask: false, hierarchyLevel: 0 },
		{ id: "3", name: "Sub-task", subtask: true, hierarchyLevel: -1 },
	],
});

const meta = parseJiraFieldMeta({
	fields: [
		{
			fieldId: "summary",
			name: "Summary",
			required: true,
			schema: { type: "string", system: "summary" },
		},
		{
			fieldId: "reporter",
			name: "Reporter",
			required: true,
			hasDefaultValue: true,
			schema: { type: "user", system: "reporter" },
		},
		{
			fieldId: "priority",
			name: "Priority",
			required: false,
			schema: { type: "priority", system: "priority" },
			allowedValues: [{ id: "3", name: "Medium" }],
		},
		{
			fieldId: "parent",
			name: "Parent",
			required: false,
			schema: { type: "issuelink", system: "parent" },
		},
		{
			fieldId: "customfield_10020",
			name: "Sprint",
			required: false,
			schema: {
				type: "array",
				items: "json",
				custom: "com.pyxis.greenhopper.jira:gh-sprint",
			},
		},
		{
			fieldId: "components",
			name: "Component",
			required: true,
			schema: { type: "array", items: "component", system: "components" },
			allowedValues: [{ id: "c1", name: "Map" }],
		},
		{
			fieldId: "customfield_1",
			name: "Rank",
			required: false,
			schema: { type: "any" },
		},
		{
			fieldId: "customfield_2",
			name: "Team",
			required: true,
			schema: { type: "team" },
		},
	],
});

describe("Jira create fields", () => {
	it("offers the types a ticket can be and picks one at the story level", () => {
		const creatable = creatableTypes(types);
		expect(creatable.map(({ name }) => name)).toEqual(["Epic", "Story"]);
		expect(chosenType(creatable, undefined)?.name).toBe("Story");
		expect(chosenType(creatable, "1")?.name).toBe("Epic");
		expect(chosenType(creatable, "3")).toBeUndefined();
		const story = chosenType(creatable, "2");
		expect(story && parentTypeNames(creatable, story)).toEqual(["Epic"]);
		expect(parentJql("GEO", ["Epic"])).toBe(
			'project = "GEO" AND issuetype in ("Epic") AND statusCategory != Done ORDER BY created DESC',
		);
	});

	it("asks for the project, type, priority, parent, sprint and the required fields only", () => {
		const fields = jiraCreateFields({
			projects: [{ id: "GEO", name: "GEO · Geo" }],
			project: "GEO",
			types: creatableTypes(types),
			type: "2",
			meta,
			choices: {
				parents: [{ id: "GEO-90", name: "GEO-90 Map tools" }],
				sprints: [{ id: "42", name: "Sprint 42 (active)" }],
			},
		});
		expect(
			fields.map(({ id, kind, required, rereads, remembered, placement }) => [
				id,
				kind,
				required,
				rereads,
				remembered,
				placement,
			]),
		).toEqual([
			["project", "choice", true, true, true, "chip"],
			["issuetype", "choice", true, true, true, "row"],
			["priority", "choice", false, false, false, "row"],
			["parent", "choice", false, false, true, "row"],
			["customfield_10020", "choice", false, false, true, "row"],
			["components", "choices", true, false, false, "row"],
			["customfield_2", "unsupported", true, false, false, "row"],
		]);
		expect(fields[4]?.options).toEqual([
			{ id: "", name: "Backlog" },
			{ id: "42", name: "Sprint 42 (active)" },
		]);
	});

	it("writes each value in the shape Jira takes and leaves out the backlog", () => {
		const fields = jiraCreateFields({
			projects: [],
			project: "GEO",
			types: creatableTypes(types),
			type: "2",
			meta,
			choices: { parents: [], sprints: [] },
		});
		const payload = jiraCreatePayload({
			fields,
			sprintField: "customfield_10020",
			title: "Snap to edges",
			body: "Done",
			labels: ["measure"],
			assignee: "acc-1",
			values: {
				project: "GEO",
				issuetype: "2",
				priority: "3",
				parent: "GEO-90",
				customfield_10020: "",
				components: ["c1"],
			},
		});
		expect(payload.fields).toMatchObject({
			summary: "Snap to edges",
			labels: ["measure"],
			assignee: { accountId: "acc-1" },
			project: { key: "GEO" },
			issuetype: { id: "2" },
			priority: { id: "3" },
			parent: { key: "GEO-90" },
			components: [{ id: "c1" }],
		});
		expect(payload.fields).not.toHaveProperty("customfield_10020");
		expect(
			jiraCreatePayload({
				fields,
				sprintField: "customfield_10020",
				title: "t",
				body: "",
				labels: [],
				assignee: null,
				values: { customfield_10020: "42" },
			}).fields["customfield_10020"],
		).toBe(42);
	});

	it("searches a title's words as text, open tickets only", () => {
		expect(similarJql('Measure tool: snap "edges" (not vertices)', "GEO")).toBe(
			'text ~ "Measure tool snap edges not vertices" AND statusCategory != Done AND project = "GEO" ORDER BY created DESC',
		);
		expect(similarJql("?? :", undefined)).toBeUndefined();
	});
});
