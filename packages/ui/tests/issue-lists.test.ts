import { describe, expect, it } from "vitest";
import { ago, worktreeOfIssue } from "../index.ts";

describe("worktreeOfIssue", () => {
	const worktree = (index: number, tracker: string, key: string) => ({
		id: `w${index}`,
		branch: `b${index}`,
		path: "/",
		index,
		archived: false,
		issue: { tracker, key, title: "", url: "" },
	});

	it("finds the worktree of the same tracker and key, never the main checkout", () => {
		const worktrees = [
			worktree(0, "github", "12"),
			worktree(1, "gitlab", "12"),
			worktree(2, "github", "12"),
		];
		expect(worktreeOfIssue(worktrees, "github", "12")?.id).toBe("w2");
		expect(worktreeOfIssue(worktrees, "github", "13")).toBeUndefined();
	});
});

describe("ago", () => {
	const now = 1_000_000_000;
	it("names the largest unit that fits", () => {
		expect(ago(now - 5_000, now)).toBe("just now");
		expect(ago(now - 125_000, now)).toBe("2m ago");
		expect(ago(now - 3 * 3_600_000, now)).toBe("3h ago");
		expect(ago(now - 50 * 3_600_000, now)).toBe("2d ago");
		expect(ago(now + 5_000, now)).toBe("just now");
	});
});
