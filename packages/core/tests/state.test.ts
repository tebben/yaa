import type { AgentEvent } from "@yaa/contracts/agent-events";
import { type CoreEvent, coreEvent } from "@yaa/contracts/core-events";
import { describe, expect, it } from "vitest";
import {
	chatEvent,
	createStateTracker,
	detailOf,
	highestState,
	isUnread,
	reduceState,
	type StateEvent,
	type StateSources,
	stateOf,
} from "../state.ts";
import { createEventLog, openDatabase } from "../storage.ts";

const worktree = "w";
const first = { worktree, chat: "first" };
const second = { worktree, chat: "second" };
const setup = { worktree, phase: "setup" } as const;
const turn: CoreEvent = { type: "chat.turn.started", ...first };
const ended: CoreEvent = {
	type: "chat.turn.ended",
	...first,
	unread: false,
	reply: "Done.",
};
const endedUnseen: CoreEvent = { ...ended, unread: true };
const viewed: CoreEvent = { type: "chat.viewed", ...first };
const failedTurn: CoreEvent = {
	type: "chat.turn.failed",
	...first,
	reason: "lost",
};
const steps: CoreEvent = { type: "worktree.steps.started", ...setup };
const failedSteps: CoreEvent = {
	type: "worktree.steps.failed",
	...setup,
	step: "pnpm install",
	reason: "Exit code 1",
	output: [],
};
const done: CoreEvent = {
	type: "worktree.done.set",
	worktree,
	done: true,
	reason: "",
};
const request = (type: "opened" | "resolved", requestId: string): CoreEvent =>
	type === "opened"
		? {
				type: "chat.request.opened",
				...first,
				requestId,
				kind: "permission",
				text: `Allow ${requestId}?`,
			}
		: { type: "chat.request.resolved", ...first, requestId };

// The events folded in one millisecond apart, from 1.
const fold = (events: readonly StateEvent[]) =>
	events.reduce<StateSources>(
		(sources, event, index) => reduceState(sources, event, index + 1),
		new Map(),
	);

const after = (...events: StateEvent[]) => {
	const sources = fold(events).get(worktree);
	return sources === undefined ? "idle" : stateOf(sources);
};

const detail = (...events: StateEvent[]) => {
	const sources = fold(events).get(worktree);
	return sources === undefined ? undefined : detailOf(sources);
};

describe("highestState", () => {
	it("orders attention, error, running, unread, done, idle", () => {
		expect(highestState([])).toBe("idle");
		expect(highestState(["idle", "done"])).toBe("done");
		expect(highestState(["done", "unread"])).toBe("unread");
		expect(highestState(["unread", "running"])).toBe("running");
		expect(highestState(["running", "error"])).toBe("error");
		expect(highestState(["error", "attention"])).toBe("attention");
	});
});

describe("reduceState", () => {
	it("needs attention until every request of a turn is resolved", () => {
		const events: CoreEvent[] = [
			turn,
			request("opened", "0"),
			request("opened", "1"),
			request("resolved", "0"),
			request("resolved", "1"),
			ended,
		];
		expect(events.map((_, at) => after(...events.slice(0, at + 1)))).toEqual([
			"running",
			"attention",
			"attention",
			"attention",
			"running",
			"idle",
		]);
	});

	it("keeps a failed turn's error until that chat's next turn", () => {
		const other: CoreEvent = { type: "chat.turn.started", ...second };
		expect(after(turn, failedTurn, other)).toBe("error");
		expect(after(turn, failedTurn, turn)).toBe("running");
	});

	it("runs and fails with the steps, until a turn moves on", () => {
		expect(after(steps)).toBe("running");
		expect(after(steps, { type: "worktree.steps.succeeded", ...setup })).toBe(
			"idle",
		);
		expect(after(steps, failedSteps)).toBe("error");
		expect(after(steps, failedSteps, turn)).toBe("running");
	});

	it("keeps the done mark until it is taken off or work starts", () => {
		expect(after(done)).toBe("done");
		expect(after(done, { ...done, done: false })).toBe("idle");
		expect(after(done, turn, ended)).toBe("idle");
		expect(
			after(done, steps, { type: "worktree.steps.succeeded", ...setup }),
		).toBe("idle");
	});

	it("ends what was under way when core starts again", () => {
		const restart: CoreEvent = { type: "core.started", pid: 1 };
		expect(after(turn, request("opened", "0"), restart)).toBe("idle");
		expect(after(turn, failedTurn, restart)).toBe("error");
		expect(after(steps, restart)).toBe("error");
		expect(after(done, restart)).toBe("done");
	});

	it("needs attention while an issue draft waits, past its turn and a restart", () => {
		const opened: CoreEvent = {
			type: "chat.draft.opened",
			...first,
			draftId: "1",
			title: "Issue draft: Snap to edges",
		};
		const resolved: CoreEvent = {
			type: "chat.draft.resolved",
			...first,
			draftId: "1",
		};
		const restart: CoreEvent = { type: "core.started", pid: 1 };
		expect(after(turn, opened, ended)).toBe("attention");
		expect(after(turn, opened, ended, restart)).toBe("attention");
		expect(after(turn, opened, ended, turn, ended)).toBe("attention");
		expect(after(turn, opened, ended, resolved)).toBe("idle");
		expect(detail(turn, opened, ended)?.reason).toEqual({
			kind: "draft",
			text: "Issue draft: Snap to edges",
		});
	});
});

describe("a reply nobody has seen", () => {
	it("is unread from a turn that ended unseen, until the chat is viewed", () => {
		expect(after(turn, endedUnseen)).toBe("unread");
		expect(after(turn, endedUnseen, viewed)).toBe("idle");
		expect(after(turn, ended)).toBe("idle");
	});

	it("goes with the next turn, and gives way to what is more urgent", () => {
		expect(after(turn, endedUnseen, turn)).toBe("running");
		expect(after(turn, endedUnseen, request("opened", "0"))).toBe("attention");
		expect(after(turn, endedUnseen, failedTurn)).toBe("error");
		expect(after(done, turn, endedUnseen)).toBe("unread");
	});

	it("waits while the agent still works, and survives a restart", () => {
		const working: CoreEvent = {
			type: "chat.agent.working",
			...first,
			working: true,
		};
		expect(after(turn, endedUnseen, working)).toBe("running");
		expect(after(turn, endedUnseen, { ...working, working: false })).toBe(
			"unread",
		);
		expect(after(turn, endedUnseen, { type: "core.started", pid: 1 })).toBe(
			"unread",
		);
	});

	it("is found by chat", () => {
		const sources = fold([turn, endedUnseen]);
		expect(isUnread(sources, "first")).toBe(true);
		expect(isUnread(sources, "second")).toBe(false);
		expect(isUnread(reduceState(sources, viewed, 3), "first")).toBe(false);
	});
});

describe("an agent's own work", () => {
	const working = (on: boolean): CoreEvent => ({
		type: "chat.agent.working",
		...first,
		working: on,
	});
	const waiting = (on: boolean): CoreEvent => ({
		type: "chat.agent.waiting",
		...first,
		waiting: on,
	});
	it("is running while it works or waits, after the turn too", () => {
		expect(after(turn, waiting(true), ended)).toBe("running");
		expect(after(turn, ended, working(true))).toBe("running");
		expect(after(turn, waiting(true), ended, waiting(false))).toBe("idle");
		expect(after(working(true), working(false))).toBe("idle");
	});

	it("takes the done mark off, and is over after a restart", () => {
		expect(after(done, working(true), working(false))).toBe("idle");
		expect(
			after(waiting(true), working(true), { type: "core.started", pid: 1 }),
		).toBe("idle");
	});
});

describe("what a state is about, and since when", () => {
	it("is the oldest waiting request, from when the first opened", () => {
		expect(
			detail(turn, request("opened", "0"), request("opened", "1")),
		).toEqual({
			since: 2,
			reason: { kind: "permission", text: "Allow 0?" },
		});
		expect(
			detail(
				turn,
				request("opened", "0"),
				request("opened", "1"),
				request("resolved", "0"),
			),
		).toEqual({ since: 2, reason: { kind: "permission", text: "Allow 1?" } });
	});

	it("names the failure, the reply and the running tool", () => {
		expect(detail(turn, failedTurn)).toEqual({
			since: 2,
			reason: { kind: "error", text: "lost" },
		});
		expect(detail(steps, failedSteps)).toEqual({
			since: 2,
			reason: { kind: "error", text: "pnpm install: Exit code 1" },
		});
		expect(detail(turn, endedUnseen)).toEqual({
			since: 2,
			reason: { kind: "reply", text: "Done." },
		});
		const tool = (
			title: string | undefined,
			toolCallId = "t1",
		): StateEvent => ({
			type: "chat.tool",
			...first,
			toolCallId,
			title,
		});
		expect(detail(turn, tool("Editing table.ts"))).toEqual({
			since: 1,
			reason: { kind: "tool", text: "Editing table.ts" },
		});
		expect(
			detail(turn, tool("Editing table.ts"), tool(undefined, "t2")),
		).toEqual({ since: 1, reason: { kind: "tool", text: "Editing table.ts" } });
		expect(detail(turn, tool("Editing table.ts"), tool(undefined))).toEqual({
			since: 1,
		});
	});

	it("takes the source that has had the state longest", () => {
		const other: StateEvent = { type: "chat.turn.started", ...second };
		expect(detail(turn, other)?.since).toBe(1);
		expect(detail(turn, other, failedTurn)?.since).toBe(3);
		expect(detail({ ...done, reason: "#199 merged: Switcher" })).toEqual({
			since: 1,
			reason: { kind: "done", text: "#199 merged: Switcher" },
		});
	});

	it("dismisses errored chats and failed steps without clearing other active sources", () => {
		const dismissError: StateEvent = {
			type: "worktree.error.dismissed",
			worktree,
		};
		expect(after(failedTurn, dismissError)).toBe("idle");
		expect(after(failedSteps, dismissError)).toBe("idle");
		expect(
			after(failedTurn, { type: "chat.turn.started", ...second }, dismissError),
		).toBe("running");
		expect(after(failedTurn, dismissError, failedTurn)).toBe("error");
	});

	it("marks unread replies read on a worktree without clearing active turns", () => {
		const dismissUnread: StateEvent = {
			type: "worktree.unread.dismissed",
			worktree,
		};
		expect(after(endedUnseen, dismissUnread)).toBe("idle");
		expect(
			after(
				endedUnseen,
				{ type: "chat.turn.started", ...second },
				dismissUnread,
			),
		).toBe("running");
		expect(after(endedUnseen, dismissUnread, endedUnseen)).toBe("unread");
	});
});

describe("chatEvent", () => {
	it("keeps only what changes state", () => {
		expect(
			chatEvent(first, [{ type: "message", text: "hi" }], false),
		).toBeUndefined();
		expect(
			chatEvent(
				first,
				[{ type: "question.resolved", requestId: "0", action: "accept" }],
				false,
			),
		).toEqual(request("resolved", "0"));
	});

	it("leaves a reply unread only when nobody looked as the turn ended", () => {
		const events: AgentEvent[] = [
			{ type: "prompt", text: "Go", attachments: [] },
			{ type: "message", text: "Done" },
			{ type: "message", text: "." },
			{ type: "turn.end", stopReason: "end_turn" },
		];
		expect(chatEvent(first, events, false)).toEqual(endedUnseen);
		expect(chatEvent(first, events, true)).toEqual(ended);
	});

	it("opens and resolves an issue draft by its id", () => {
		const shown: AgentEvent = {
			type: "issueDraft",
			id: "1",
			title: "Snap to edges",
			body: "",
			labels: [],
			assignee: null,
			fields: {},
			tracker: { name: "GitHub", repo: "acme/app", visibility: "public" },
		};
		expect(chatEvent(first, [shown], false)).toEqual({
			type: "chat.draft.opened",
			...first,
			draftId: "1",
			title: "Issue draft: Snap to edges",
		});
		expect(
			chatEvent(
				first,
				[
					shown,
					{
						type: "issueDraft.resolved",
						id: "1",
						outcome: { kind: "discarded" },
					},
				],
				false,
			),
		).toEqual({ type: "chat.draft.resolved", ...first, draftId: "1" });
	});

	it("says what a permission request asks, from its tool call's title", () => {
		const events: AgentEvent[] = [
			{
				type: "tool.start",
				toolCallId: "t1",
				title: "Bash: pnpm db:migrate",
				status: "pending",
			},
			{ type: "permission", requestId: "r1", toolCallId: "t1", options: [] },
		];
		expect(chatEvent(first, events, false)).toEqual({
			type: "chat.request.opened",
			...first,
			requestId: "r1",
			kind: "permission",
			text: "Bash: pnpm db:migrate",
		});
	});
});

describe("createStateTracker", () => {
	it("derives the same states from a long log after a restart", () => {
		const log = createEventLog(openDatabase(":memory:"), coreEvent);
		const tracker = createStateTracker(log);
		let changes = 0;
		tracker.onChange(() => {
			changes += 1;
		});
		// More events than one read of the log returns.
		for (let count = 0; count < 600; count += 1) {
			tracker.append(turn);
			tracker.append(ended);
		}
		tracker.append(done);
		tracker.append(done);
		expect(changes).toBe(1201);
		const again = createStateTracker(log);
		expect(again.states()).toEqual({ w: "done" });
		expect(again.details()).toEqual(tracker.details());
	});
});
