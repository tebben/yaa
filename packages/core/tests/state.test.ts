import type { AgentEvent } from "@yaa/contracts/agent-events";
import { type CoreEvent, coreEvent } from "@yaa/contracts/core-events";
import { describe, expect, it } from "vitest";
import {
	chatEvent,
	createStateTracker,
	highestState,
	isUnread,
	reduceState,
	type StateSources,
	stateOf,
} from "../state.ts";
import { createEventLog, openDatabase } from "../storage.ts";

const worktree = "w";
const first = { worktree, chat: "first" };
const second = { worktree, chat: "second" };
const setup = { worktree, phase: "setup" } as const;
const turn: CoreEvent = { type: "chat.turn.started", ...first };
const ended: CoreEvent = { type: "chat.turn.ended", ...first, unread: false };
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
const done: CoreEvent = { type: "worktree.done.set", worktree, done: true };
const request = (
	type: "opened" | "resolved",
	requestId: string,
): CoreEvent => ({
	type: `chat.request.${type}`,
	...first,
	requestId,
});

const after = (...events: CoreEvent[]) => {
	const none: StateSources = new Map();
	const sources = events.reduce(reduceState, none).get(worktree);
	return sources === undefined ? "idle" : stateOf(sources);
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
		const none: StateSources = new Map();
		const sources = [turn, endedUnseen].reduce(reduceState, none);
		expect(isUnread(sources, "first")).toBe(true);
		expect(isUnread(sources, "second")).toBe(false);
		expect(isUnread([viewed].reduce(reduceState, sources), "first")).toBe(
			false,
		);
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

describe("chatEvent", () => {
	it("keeps only what changes state", () => {
		expect(
			chatEvent(first, { type: "message", text: "hi" }, false),
		).toBeUndefined();
		expect(
			chatEvent(
				first,
				{ type: "question.resolved", requestId: "0", action: "accept" },
				false,
			),
		).toEqual(request("resolved", "0"));
	});

	it("leaves a reply unread only when nobody looked as the turn ended", () => {
		const end: AgentEvent = { type: "turn.end", stopReason: "end_turn" };
		expect(chatEvent(first, end, false)).toEqual(endedUnseen);
		expect(chatEvent(first, end, true)).toEqual(ended);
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
		expect(createStateTracker(log).states()).toEqual({ w: "done" });
	});
});
