import type { JiraIssueSummary } from "@yaa/contracts/jira";
import { describe, expect, it } from "vitest";
import {
	facetValues,
	groupByStatus,
	isHidden,
	isScoped,
	matchesTicket,
	scopeOf,
	toggleStatus,
} from "../board.ts";

const ticket = (
	key: string,
	state: string,
	stateCategory: "todo" | "in-progress" | "done",
	extra: Partial<JiraIssueSummary> = {},
): JiraIssueSummary => ({
	key,
	title: `Ticket ${key}`,
	description: "",
	state,
	stateCategory,
	assignee: null,
	assigneeAccountId: null,
	labels: [],
	url: "",
	issueType: "Task",
	sprint: null,
	priority: null,
	...extra,
});

describe("matchesTicket", () => {
	const one = ticket("APP-1", "To Do", "todo", {
		title: "Tiles flicker",
		assignee: "Ann",
		issueType: "Bug",
		sprint: "Sprint 4",
		labels: ["map"],
	});

	it("needs every word, in the key, title, labels, people, type or sprint", () => {
		expect(matchesTicket(one, { query: "" })).toBe(true);
		expect(matchesTicket(one, { query: "app-1 FLICKER" })).toBe(true);
		expect(matchesTicket(one, { query: "map ann bug sprint" })).toBe(true);
		expect(matchesTicket(one, { query: "flicker pan" })).toBe(false);
	});

	it("needs the assignee, type and sprint that were clicked", () => {
		expect(matchesTicket(one, { query: "", assignee: "Ann" })).toBe(true);
		expect(matchesTicket(one, { query: "", assignee: "Bo" })).toBe(false);
		expect(matchesTicket(one, { query: "", issueType: "Task" })).toBe(false);
		expect(matchesTicket(one, { query: "", sprint: "Sprint 4" })).toBe(true);
	});

	it("takes Unassigned for a ticket nobody has", () => {
		const nobody = ticket("APP-2", "To Do", "todo");
		expect(matchesTicket(nobody, { query: "", assignee: "Unassigned" })).toBe(
			true,
		);
		expect(matchesTicket(one, { query: "", assignee: "Unassigned" })).toBe(
			false,
		);
	});
});

describe("groupByStatus", () => {
	const tickets = [
		ticket("A-1", "Done", "done"),
		ticket("A-2", "In Review", "in-progress"),
		ticket("A-3", "To Do", "todo"),
		ticket("A-4", "In Progress", "in-progress"),
		ticket("A-5", "To Do", "todo"),
	];

	it("orders the statuses by category, then name, and keeps their tickets", () => {
		const groups = groupByStatus(tickets);
		expect(groups.map(({ name }) => name)).toEqual([
			"To Do",
			"In Progress",
			"In Review",
			"Done",
		]);
		expect(groups[0]?.tickets.map(({ key }) => key)).toEqual(["A-3", "A-5"]);
	});

	it("hides the done category until the user chooses", () => {
		const groups = groupByStatus(tickets);
		const shown = (hidden: Set<string> | undefined) =>
			groups
				.filter((group) => !isHidden(group, hidden))
				.map(({ name }) => name);
		expect(shown(undefined)).toEqual(["To Do", "In Progress", "In Review"]);

		const withDone = toggleStatus(groups, undefined, "Done");
		expect(shown(withDone)).toEqual([
			"To Do",
			"In Progress",
			"In Review",
			"Done",
		]);
		expect(shown(toggleStatus(groups, withDone, "To Do"))).toEqual([
			"In Progress",
			"In Review",
			"Done",
		]);
	});
});

describe("facetValues", () => {
	it("lists each value once, with Unassigned for nobody and none for no sprint", () => {
		const tickets = [
			ticket("A-1", "To Do", "todo", { assignee: "Ann", sprint: "S1" }),
			ticket("A-2", "To Do", "todo", { assignee: "Ann" }),
			ticket("A-3", "To Do", "todo", { issueType: "Bug" }),
		];
		expect(facetValues(tickets, "assignee")).toEqual(["Ann", "Unassigned"]);
		expect(facetValues(tickets, "issueType")).toEqual(["Task", "Bug"]);
		expect(facetValues(tickets, "sprint")).toEqual(["S1"]);
	});
});

describe("scopeOf", () => {
	it("reads the keys as a list and drops blank fields", () => {
		expect(
			scopeOf(
				{
					"jira.projectKeys": "app, web;ops  data",
					"jira.parent": " APP-1 ",
					"jira.jql": "  ",
					"other.jql": "ignored",
				},
				"jira",
			),
		).toEqual({ projectKeys: ["app", "web", "ops", "data"], parent: "APP-1" });
		expect(scopeOf({}, "jira")).toEqual({ projectKeys: [] });
	});

	it("is scoped by keys, a parent or JQL, and by nothing else", () => {
		expect(isScoped(scopeOf({}, "jira"))).toBe(false);
		expect(isScoped(scopeOf({ "jira.parent": "APP-1" }, "jira"))).toBe(true);
		expect(
			isScoped(scopeOf({ "x.jql": "assignee = currentUser()" }, "x")),
		).toBe(true);
	});
});
