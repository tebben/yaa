import { describe, expect, it } from "vitest";
import {
	createdIssueNumber,
	createField,
	issueLabel,
	issueText,
	issueTrackerProtocol,
} from "../issue-tracker.ts";

describe("createdIssueNumber", () => {
	it("reads the number from the link gh or glab prints last", () => {
		expect(
			createdIssueNumber(
				"Creating issue in acme/app\n\nhttps://github.com/acme/app/issues/233\n",
			),
		).toBe("233");
		expect(createdIssueNumber("https://gitlab.com/acme/app/-/issues/7\n")).toBe(
			"7",
		);
		expect(createdIssueNumber("nothing here")).toBeUndefined();
	});
});

describe("New issue requests", () => {
	it("fills a field's defaults and refuses an empty title", () => {
		expect(
			createField.parse({
				id: "priority",
				name: "Priority",
				required: false,
				kind: "choice",
			}),
		).toMatchObject({ options: [], rereads: false, placement: "row" });
		const create = issueTrackerProtocol.requests["issues.create"].params;
		expect(create.safeParse({ title: "  ", body: "" }).success).toBe(false);
		expect(create.parse({ title: " Snap to edges ", body: "" })).toMatchObject({
			title: "Snap to edges",
			labels: [],
			assignee: null,
			fields: {},
		});
	});
});

describe("issueLabel", () => {
	it("puts a number after a hash and leaves a key", () => {
		expect(issueLabel("12")).toBe("#12");
		expect(issueLabel("PROJ-12")).toBe("PROJ-12");
	});
});

describe("issueText", () => {
	const issue = {
		key: "12",
		title: "Tiles flicker",
		url: "https://example.test/12",
		description: "On zoom.",
	};

	it("gives the key, title and link, then the description", () => {
		expect(issueText(issue)).toBe(
			"Issue 12: Tiles flicker\nhttps://example.test/12\n\nOn zoom.",
		);
	});

	it("leaves out a description that is blank", () => {
		expect(issueText({ ...issue, description: " \n" })).toBe(
			"Issue 12: Tiles flicker\nhttps://example.test/12",
		);
	});
});
