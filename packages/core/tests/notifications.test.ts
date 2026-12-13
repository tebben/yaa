import type { Project } from "@yaa/contracts/projects";
import type {
	ChangeRequest,
	CheckJob,
	CheckStatus,
} from "@yaa/contracts/source-control";
import type { StateDetail, WorktreeState } from "@yaa/contracts/worktree-state";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
	checksNotice,
	createNotifier,
	finishedChecks,
	stateNotice,
} from "../notifications.ts";

const project: Project = {
	id: "p",
	name: "demo",
	path: "/demo",
	defaultBranch: "main",
	worktrees: [
		{ id: "w0", branch: "main", path: "/demo", index: 0, archived: false },
		{ id: "w1", branch: "feat", path: "/w1", index: 1, archived: false },
		{ id: "w2", branch: "old", path: "/w2", index: 2, archived: true },
	],
};

const job = (status: CheckStatus): CheckJob => ({
	id: status,
	name: status,
	status,
	hasLog: false,
});

const request = (
	sourceBranch: string,
	statuses: CheckStatus[],
	headSha = "a",
): ChangeRequest => ({
	number: 7,
	title: "Request 7",
	description: "",
	state: "open",
	url: "",
	author: "a",
	sourceBranch,
	targetBranch: "main",
	fetchRef: "pull/7/head",
	headSha,
	reviewState: "none",
	mergeability: "mergeable",
	canMerge: true,
	checks: statuses.map(job),
	createdAt: 1,
	updatedAt: 1,
});

const place = { project: "demo", branch: "feat" };

describe("notification text", () => {
	it("names the state, then the first line of its reason", () => {
		const detail: StateDetail = {
			since: 1,
			reason: { kind: "question", text: "Run pnpm test?\nIt takes a while." },
		};
		expect(stateNotice(place, "attention", detail)).toEqual({
			title: "demo · feat",
			body: "Needs attention: Run pnpm test?",
			state: "attention",
		});
		expect(stateNotice(place, "done", { since: 1 }).body).toBe(
			"Ready to finish",
		);
	});

	it("says how the checks finished, coloured by how they went", () => {
		expect(
			checksNotice(place, [job("failed"), job("passed"), job("passed")]),
		).toEqual({
			title: "demo · feat",
			body: "Checks failed: 1 failed · 2 passed",
			state: "error",
		});
		expect(checksNotice(place, [job("passed")]).state).toBe("done");
	});
});

describe("finished checks", () => {
	it("finds checks that ran and then passed or failed, on the same head", () => {
		const first = finishedChecks(new Map(), project, [
			request("feat", ["running"]),
		]);
		expect(first.finished).toEqual([]);
		const second = finishedChecks(first.seen, project, [
			request("feat", ["failed"]),
		]);
		expect(second.finished).toEqual([
			{ worktree: "w1", checks: [job("failed")] },
		]);
		const third = finishedChecks(second.seen, project, [
			request("feat", ["failed"]),
		]);
		expect(third.finished).toEqual([]);
	});

	it("says nothing for the first list, a new head, the main checkout or an archived worktree", () => {
		expect(
			finishedChecks(new Map(), project, [request("feat", ["passed"])])
				.finished,
		).toEqual([]);
		const running = finishedChecks(new Map(), project, [
			request("feat", ["running"]),
			request("main", ["running"]),
			request("old", ["running"]),
		]);
		expect(
			finishedChecks(running.seen, project, [
				request("feat", ["passed"], "b"),
				request("main", ["passed"]),
				request("old", ["passed"]),
			]).finished,
		).toEqual([]);
	});
});

describe("the notifier", () => {
	afterEach(() => {
		vi.useRealTimers();
	});

	const setup = (
		off: { event: string; worktree?: string }[] = [],
		initial: Record<string, WorktreeState> = {},
	) => {
		let states: Partial<Record<string, WorktreeState>> = initial;
		let on = true;
		const show = vi.fn();
		const shown = vi.fn();
		const badge = vi.fn();
		const changed = vi.fn();
		const notifier = createNotifier({
			projects: () => [project],
			states: () => states,
			details: () => ({}),
			on: () => on,
			enabled: (event, id) =>
				!off.some((one) => one.event === event && one.worktree === id),
			sound: () => ({ sound: "pop", volume: 50 }),
			show,
			shown,
			badge,
			changed,
			now: Date.now,
		});
		const set = (next: Partial<Record<string, WorktreeState>>) => {
			states = next;
			notifier.update();
		};
		// Turns notifications on or off, as a settings change would.
		const turn = (next: boolean) => {
			on = next;
			notifier.update();
		};
		return { notifier, set, turn, show, shown, badge, changed };
	};

	it("notifies a state entered while the window is not in front, once", () => {
		const { notifier, set, show, shown } = setup();
		set({ w1: "attention" });
		expect(show).not.toHaveBeenCalled();
		notifier.focus(false);
		set({ w1: "running" });
		set({ w1: "unread" });
		set({ w1: "unread" });
		expect(show).toHaveBeenCalledExactlyOnceWith({
			key: "worktree/w1",
			link: "worktree/w1",
			title: "demo · feat",
			body: "Unread reply",
			state: "unread",
		});
		expect(shown).toHaveBeenCalledExactlyOnceWith({ sound: "pop", volume: 50 });
	});

	it("leaves out states at the start, archived worktrees and events the settings turned off", () => {
		const { notifier, set, show } = setup(
			[{ event: "error", worktree: "w1" }],
			{
				w1: "attention",
			},
		);
		notifier.focus(false);
		notifier.update();
		set({ w1: "error", w2: "attention" });
		expect(show).not.toHaveBeenCalled();
	});

	it("counts what waits on you in the badge, when the count changes", () => {
		const { set, badge } = setup([], { w1: "attention" });
		set({ w1: "attention", w0: "running" });
		set({ w1: "error", w0: "unread", w2: "error" });
		expect(badge.mock.calls).toEqual([[1], [2]]);
	});

	it("shows nothing and clears the badge while notifications are off", () => {
		const { notifier, set, turn, show, badge } = setup([], { w1: "attention" });
		notifier.focus(false);
		turn(false);
		set({ w1: "error" });
		expect(show).not.toHaveBeenCalled();
		turn(true);
		expect(badge.mock.calls).toEqual([[1], [0], [1]]);
	});

	it("is quiet while snoozed, until the snooze ends", () => {
		vi.useFakeTimers();
		const { notifier, set, show, changed } = setup();
		notifier.focus(false);
		notifier.snooze(30);
		set({ w1: "error" });
		expect(show).not.toHaveBeenCalled();
		vi.advanceTimersByTime(30 * 60_000);
		expect(notifier.state()).toEqual({ snoozed: null });
		expect(changed).toHaveBeenLastCalledWith({ snoozed: null });
		set({ w1: "done" });
		expect(show).toHaveBeenCalledOnce();
	});

	it("notifies checks that finished", () => {
		const { notifier, show } = setup();
		notifier.focus(false);
		notifier.listed(project, [request("feat", ["running"])]);
		notifier.listed(project, [request("feat", ["passed"])]);
		expect(show).toHaveBeenCalledExactlyOnceWith({
			key: "worktree/w1",
			link: "worktree/w1",
			title: "demo · feat",
			body: "Checks passed: 1 passed",
			state: "done",
		});
	});

	it("links a workflow's Notify step to its run", () => {
		const { notifier, show } = setup();
		notifier.focus(false);
		notifier.message("r1", "w1", "Plan ready", "Review it");
		expect(show).toHaveBeenCalledExactlyOnceWith({
			key: "worktree/w1",
			link: "section/workflows/run/r1",
			title: "Plan ready",
			body: "Review it",
			state: "attention",
		});
	});

	it("shows a plugin's notification, one per key, unless From plugins is off", () => {
		const { notifier, show } = setup();
		notifier.focus(false);
		notifier.post("bots", { title: "Answer", body: "Ready", key: "b1" });
		expect(show).toHaveBeenCalledExactlyOnceWith({
			key: "plugin/bots/b1",
			title: "Answer",
			body: "Ready",
		});
		const quiet = setup([{ event: "plugin" }]);
		quiet.notifier.focus(false);
		quiet.notifier.post("bots", { title: "Answer", body: "Ready" });
		expect(quiet.show).not.toHaveBeenCalled();
	});
});
