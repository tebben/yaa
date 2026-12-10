import type { IssueTrackerMatch } from "@yaa/contracts/issue-tracker";
import { describe, expect, it, vi } from "vitest";
import { createTrackedIssue, type IssueEntry } from "../index.ts";

type Issue = { key: string };

const match: IssueTrackerMatch = {
	connector: "tracker",
	repo: {
		host: "example.com",
		owner: "team",
		name: "app",
		fullPath: "team/app",
		remoteUrl: "https://example.com/team/app.git",
	},
};

// A tracker found at once, whose issue the test hands out by `show`.
const setup = ({ key }: { key: string | undefined } = { key: "7" }) => {
	let show: (entry: IssueEntry<Issue>) => void = () => {};
	const invalidate = vi.fn(async () => {});
	const watch = vi.fn(
		(
			_found: IssueTrackerMatch,
			_key: string,
			listener: (entry: IssueEntry<Issue>) => void,
		) => {
			show = listener;
			return { dispose() {}, refresh: async () => {} };
		},
	);
	const tracked = createTrackedIssue<Issue>({
		connectors: {
			watchIssueTracker(_project, listener) {
				listener(match);
				return { dispose() {} };
			},
			invalidate,
		},
		project: "p",
		key,
		watch,
	});
	const ready = () => show({ status: "ready", data: { issue: { key: "7" } } });
	return { tracked, invalidate, watch, ready };
};

describe("createTrackedIssue", () => {
	it("says a worktree without an issue has none, without watching", () => {
		const { tracked, watch } = setup({ key: undefined });
		expect(tracked.absence).toEqual({ kind: "no-issue" });
		expect(watch).not.toHaveBeenCalled();
	});

	it("shows the issue the cache holds", () => {
		const { tracked, ready } = setup();
		expect(tracked.absence).toEqual({ kind: "loading" });
		ready();
		expect(tracked.issue?.key).toBe("7");
		expect(tracked.absence).toBeUndefined();
	});

	it("reads the repository anew after a change", async () => {
		const { tracked, invalidate, ready } = setup();
		ready();
		const action = vi.fn(async () => {});
		await tracked.change(action);
		expect(action).toHaveBeenCalledWith(match, "7");
		expect(invalidate).toHaveBeenCalledWith("tracker", "team/app");
		expect(tracked.busy).toBe(false);
	});

	it("runs one change at a time", async () => {
		const { tracked, ready } = setup();
		ready();
		let finish = () => {};
		const first = tracked.change(
			() =>
				new Promise<void>((resolve) => {
					finish = resolve;
				}),
		);
		const second = vi.fn(async () => {});
		await tracked.change(second);
		expect(second).not.toHaveBeenCalled();
		finish();
		await first;
	});

	it("keeps a failed change's problem until the next change", async () => {
		const { tracked, ready } = setup();
		ready();
		await tracked.change(async () => {
			throw new Error("denied");
		});
		expect(tracked.problem).toBe("denied");
		await tracked.change(async () => {});
		expect(tracked.problem).toBeUndefined();
	});
});
