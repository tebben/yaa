import { describe, expect, it } from "vitest";
import { issueLabel, issueText } from "../issue-tracker.ts";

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
