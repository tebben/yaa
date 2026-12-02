import { describe, expect, it } from "vitest";
import {
	prefill,
	titleFromBranch,
	withClosing,
	withIssue,
	withTicket,
} from "../prefill.ts";

describe("withClosing", () => {
	it("adds the line to a description, or makes it the description", () => {
		expect(withClosing("- feat: a", "12")).toBe("- feat: a\n\nCloses #12");
		expect(withClosing("", "12")).toBe("Closes #12");
	});

	it("leaves a description that closes the issue already", () => {
		expect(withClosing("Fix.\n\ncloses #12", "12")).toBe("Fix.\n\ncloses #12");
		expect(withClosing("Closes #123", "12")).toBe("Closes #123\n\nCloses #12");
	});

	it("leaves it for no issue, or a key that is not a number", () => {
		expect(withClosing("Fix.", undefined)).toBe("Fix.");
		expect(withClosing("Fix.", "PROJ-12")).toBe("Fix.");
	});
});

describe("withTicket", () => {
	it("puts a Jira key in front of the title", () => {
		expect(withTicket("Fix the tiles", "PROJ-12")).toBe(
			"PROJ-12: Fix the tiles",
		);
	});

	it("leaves a title that starts with the key, a number and no issue", () => {
		expect(withTicket("proj-12: Fix", "PROJ-12")).toBe("proj-12: Fix");
		expect(withTicket("Fix", "12")).toBe("Fix");
		expect(withTicket("Fix", undefined)).toBe("Fix");
	});
});

describe("withIssue", () => {
	it("ties a draft to the issue the way its tracker reads", () => {
		const draft = { title: "Fix", description: "Details" };
		expect(withIssue(draft, "12")).toEqual({
			title: "Fix",
			description: "Details\n\nCloses #12",
		});
		expect(withIssue(draft, "PROJ-12")).toEqual({
			title: "PROJ-12: Fix",
			description: "Details",
		});
	});
});

describe("titleFromBranch", () => {
	it("reads the last part as words", () => {
		expect(titleFromBranch("feat/parse-blocks")).toBe("Parse blocks");
		expect(titleFromBranch("fix_tile_cache")).toBe("Fix tile cache");
		expect(titleFromBranch("main")).toBe("Main");
	});
});

describe("prefill", () => {
	it("takes the subject of a single commit", () => {
		expect(prefill(["feat: parse"], "feat-parser")).toEqual({
			title: "feat: parse",
			description: "",
		});
	});

	it("lists several commits under the branch's name", () => {
		expect(prefill(["feat: a", "fix: b"], "feat-parser")).toEqual({
			title: "Feat parser",
			description: "- feat: a\n- fix: b",
		});
	});

	it("starts empty without commits", () => {
		expect(prefill([], "x").description).toBe("");
	});
});
