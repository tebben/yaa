import { ConnectorError } from "@yaa/contracts/connectors";
import type { CreateField } from "@yaa/contracts/issue-tracker";
import {
	applyDraft,
	blockedLine,
	blockers,
	failureOf,
	fieldValues,
	issueBody,
	issueMarkdown,
	linkRelated,
	namedLabels,
	namedPerson,
	namedValues,
	nextReread,
	noteOf,
	offeredValues,
	quoteMarkdown,
	quoteShown,
	rememberedValues,
	rereadValues,
	splitText,
	toRemember,
} from "@yaa/web/issue-form";
import { describe, expect, it } from "vitest";

const field = (
	given: Pick<CreateField, "id" | "kind"> & Partial<CreateField>,
): CreateField => ({
	name: given.id,
	required: false,
	options: [],
	rereads: false,
	remembered: false,
	placement: "row",
	...given,
});

const project = field({
	id: "project",
	kind: "choice",
	options: [{ id: "APP", name: "App" }],
	value: "APP",
	rereads: true,
	remembered: true,
});
const sprint = field({
	id: "sprint",
	kind: "choice",
	options: [
		{ id: "", name: "Backlog" },
		{ id: "13", name: "Sprint 13" },
	],
	value: "",
	remembered: true,
});
const components = field({
	id: "components",
	kind: "choices",
	required: true,
	options: [{ id: "1", name: "Map" }],
});
const version = field({ id: "version", kind: "unsupported", required: true });

describe("splitText and noteOf", () => {
	it("splits at the first line break and joins title and body back", () => {
		expect(splitText("Fix it")).toEqual({ title: "Fix it", body: "" });
		expect(splitText("Fix it\nwhy\nmore")).toEqual({
			title: "Fix it",
			body: "why\nmore",
		});
		expect(noteOf({ title: "Fix it", body: "why" })).toBe("Fix it\n\nwhy");
		expect(noteOf({ title: "Fix it", body: "  " })).toBe("Fix it");
	});
});

describe("applyDraft", () => {
	const started = { title: "crash on resize", body: "" };
	const draft = {
		title: "Fix the crash",
		body: "## Problem",
		labels: ["bug"],
	};

	it("fills the fields left as they were when the draft started", () => {
		expect(applyDraft({ ...started, labels: [] }, started, draft)).toEqual(
			draft,
		);
	});

	it("keeps what the user typed or picked while it drafted", () => {
		expect(
			applyDraft(
				{ title: "crash on resize", body: "my notes", labels: ["ui"] },
				started,
				draft,
			),
		).toEqual({ title: "Fix the crash", body: "my notes", labels: ["ui"] });
	});
});

describe("linkRelated and issueMarkdown", () => {
	it("adds a related line once", () => {
		expect(linkRelated("", "#204")).toBe("Related: #204");
		const linked = linkRelated("Body\n", "#204");
		expect(linked).toBe("Body\n\nRelated: #204");
		expect(linkRelated(linked, "#204")).toBe(linked);
	});

	it("writes the title as a heading over the body", () => {
		expect(issueMarkdown({ title: " Fix ", body: "" })).toBe("# Fix\n");
		expect(issueMarkdown({ title: "Fix", body: "Why" })).toBe("# Fix\n\nWhy");
	});
});

describe("quoteMarkdown and issueBody", () => {
	const code = {
		kind: "code",
		path: "src/a.ts",
		source: "worktree",
		startLine: 4,
		endLine: 5,
		language: "typescript",
		text: "const a = 1;\n\nreturn a;\n",
	} as const;

	it("quotes code with its place, and its permalink once found", () => {
		const body = [
			"> ```typescript",
			"> const a = 1;",
			">",
			"> return a;",
			"> ```",
		];
		expect(quoteMarkdown(code, { kind: "finding" })).toBe(
			["> `src/a.ts:4-5`", ...body].join("\n"),
		);
		expect(quoteMarkdown(code, { kind: "none" })).toBe(
			["> `src/a.ts:4-5` · not pushed", ...body].join("\n"),
		);
		expect(
			quoteMarkdown(
				{ ...code, endLine: 4 },
				{
					kind: "found",
					commit: "abcdef123",
					remote: "origin",
					url: "https://h/x",
				},
			).split("\n")[0],
		).toBe("> [`src/a.ts:4`](https://h/x) · abcdef1");
	});

	it("quotes a log with a link to where it came from, fenced past its backticks", () => {
		expect(
			quoteMarkdown(
				{
					kind: "log",
					title: "Check unit failed",
					text: "a ``` b",
					url: "https://ci/1",
				},
				{ kind: "finding" },
			),
		).toBe(
			[
				"> [Check unit failed](https://ci/1)",
				"> ````text",
				"> a ``` b",
				"> ````",
			].join("\n"),
		);
	});

	it("adds the quote under what was written", () => {
		expect(issueBody("Why\n", "> q")).toBe("Why\n\n> q");
		expect(issueBody("", "> q")).toBe("> q");
		expect(issueBody("Why", "")).toBe("Why");
	});

	it("shows the quote's link as its text", () => {
		expect(quoteShown("> [`a.ts:4`](https://h/x#L4) · abc1234\n> [b](c)")).toBe(
			"> `a.ts:4` · abc1234\n> [b](c)",
		);
	});
});

describe("failureOf", () => {
	it("offers signing in for an auth failure and a time for a rate limit", () => {
		expect(failureOf(new ConnectorError("auth", "Signed out"), 0)).toEqual({
			message: "Signed out",
			signIn: true,
			retryAt: undefined,
		});
		expect(
			failureOf(new ConnectorError("rate-limit", "Slow down", 60_000), 1000)
				.retryAt,
		).toBe(61_000);
		expect(failureOf(new Error("Offline"), 0)).toEqual({
			message: "Offline",
			signIn: false,
			retryAt: undefined,
		});
	});
});

describe("field values", () => {
	it("brings back remembered values only for remembered fields that still offer them", () => {
		expect(
			rememberedValues([project, sprint, components], {
				project: "WEB",
				sprint: "13",
				components: ["1"],
			}),
		).toEqual({ sprint: "13" });
	});

	it("settles the fields that reread one at a time, only with values they offer", () => {
		const type = field({
			id: "issuetype",
			kind: "choice",
			options: [{ id: "1", name: "Story" }],
			rereads: true,
		});
		expect(
			nextReread([project, type], { project: "APP", issuetype: "1" }, {}),
		).toBe(project);
		expect(
			nextReread(
				[project, type],
				{ project: "APP", issuetype: "1" },
				{ project: "APP" },
			),
		).toBe(type);
		expect(nextReread([project, type], { project: "WEB" }, {})).toBeUndefined();
		expect(
			offeredValues([project, sprint], { project: "WEB", sprint: "13" }),
		).toEqual({ sprint: "13" });
	});

	it("takes the chosen value over the tracker's default", () => {
		expect(fieldValues([project, sprint], { sprint: "13" })).toEqual({
			project: "APP",
			sprint: "13",
		});
		expect(
			rereadValues([project, sprint], { project: "APP", sprint: "13" }),
		).toEqual({ project: "APP" });
	});

	it("names the required fields without a value and those it cannot ask for", () => {
		expect(blockers([project, components, version], {})).toEqual({
			missing: ["components"],
			unsupported: ["version"],
		});
		expect(blockers([components], { components: ["1"] }).missing).toEqual([]);
	});

	it("remembers the labels, assignee and remembered fields", () => {
		expect(
			toRemember(
				[project, sprint, components],
				{ project: "APP", sprint: "13", components: ["1"] },
				["bug"],
				"ana",
			),
		).toEqual({
			labels: ["bug"],
			assignee: "ana",
			fields: { project: "APP", sprint: "13" },
		});
	});
});

describe("an agent's draft", () => {
	const priority = field({
		id: "priority",
		name: "Priority",
		kind: "choice",
		options: [{ id: "2", name: "High" }],
	});
	const points = field({ id: "points", name: "Story points", kind: "number" });

	it("takes the fields it names by name, and their options by name or id", () => {
		expect(
			namedValues([priority, components, points, version], {
				priority: "high",
				components: "Map, 1",
				"Story points": "3",
				version: "1.0",
				Sprint: "Sprint 13",
			}),
		).toEqual({ priority: "2", components: ["1", "1"], points: 3 });
		expect(namedValues([priority], { Priority: "Urgent" })).toEqual({});
	});

	it("keeps the labels and the person the tracker has", () => {
		expect(namedLabels(["Bug", "ux"], ["bug", "perf"])).toEqual(["Bug"]);
		const people = [{ id: "ana", name: "Ana Lima" }];
		expect(namedPerson(people, "ana lima")).toBe("ana");
		expect(namedPerson(people, "ANA")).toBe("ana");
		expect(namedPerson(people, "bo")).toBeNull();
		expect(namedPerson(people, null)).toBeNull();
	});

	it("says in one line what stops Create", () => {
		expect(blockedLine(blockers([project, components, version], {}))).toBe(
			"components needed; version not supported here",
		);
	});
});
