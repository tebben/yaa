import { describe, expect, it } from "vitest";
import {
	reviewCall,
	reviewPromptTitle,
	summarize,
	type TranscriptItem,
	toolFace,
} from "../transcript.ts";

type Tool = Extract<TranscriptItem, { kind: "tool" }>;

const tool = (extra: Partial<Tool>): Tool => ({
	key: 0,
	at: undefined,
	until: undefined,
	kind: "tool",
	toolCallId: "0",
	title: "Do it",
	tool: "other",
	name: undefined,
	input: {},
	status: "completed",
	locations: [],
	output: [],
	...extra,
});

describe("reviewPromptTitle", () => {
	const of = (action: "fix" | "verify" | "start", ids: string[]) =>
		reviewPromptTitle({ worktree: "w", action, ids });

	it("counts what a fix and its verification are about", () => {
		expect(of("fix", ["a"])).toBe("Fix 1 finding");
		expect(of("fix", ["a", "b"])).toBe("Fix 2 findings");
		expect(of("verify", ["a"])).toBe("Verify 1 fix");
		expect(of("verify", ["a", "b"])).toBe("Verify 2 fixes");
	});

	it("names a review that starts", () => {
		expect(of("start", [])).toBe("Review this branch");
	});
});

describe("reviewCall", () => {
	it("says what was found, and when it must be fixed", () => {
		expect(
			reviewCall("mcp__yaa__review_add_finding", {
				weight: "must",
				title: "No test",
			}),
		).toEqual({
			verb: "Found, must fix",
			subject: "No test",
			finding: undefined,
		});
		expect(
			reviewCall("review_add_finding", { weight: "could", title: "Naming" }),
		).toMatchObject({ verb: "Found", subject: "Naming" });
	});

	it("names the finding a call resolves, withdraws or answers", () => {
		expect(
			reviewCall("review_update_finding", { id: "#3", state: "resolved" }),
		).toEqual({ verb: "Resolved", subject: "#3", finding: "#3" });
		expect(
			reviewCall("review_update_finding", { id: "#3", state: "withdrawn" }),
		).toMatchObject({ verb: "Withdrew" });
		expect(reviewCall("review_update_finding", { id: "#3" })).toMatchObject({
			verb: "Changed",
		});
		expect(reviewCall("review_reply", { id: "#3" })).toMatchObject({
			verb: "Replied on",
			finding: "#3",
		});
	});

	it("gives the verdict its title", () => {
		expect(
			reviewCall("review_set_summary", { verdict: "needsChanges" }),
		).toMatchObject({ verb: "Verdict", subject: "Needs changes" });
	});

	it("leaves any other tool alone", () => {
		expect(reviewCall("mcp__yaa__issue_draft", {})).toBeUndefined();
		expect(reviewCall("preview_add_finding", {})).toBeUndefined();
	});
});

describe("a review tool's call in the transcript", () => {
	it("reads as a review step, by the agent's name or its title", () => {
		const named = tool({
			name: "mcp__yaa__review_reply",
			input: { id: "#1" },
		});
		const titled = tool({ title: "review_set_reading_order" });
		expect(toolFace(named).type).toBe("review");
		expect(toolFace(titled).type).toBe("review");
		expect(summarize([named, titled])).toBe("2 review steps");
	});
});
