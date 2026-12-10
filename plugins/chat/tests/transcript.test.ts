import type { AgentEvent } from "@yaa/contracts/agent-events";
import { describe, expect, it } from "vitest";
import {
	activityLabel,
	appendEvents,
	chatStatus,
	chatTitle,
	draftsLabel,
	EMPTY_TRANSCRIPT,
	promptPlaceholder,
} from "../transcript.ts";

const prompt: AgentEvent = {
	type: "prompt",
	text: "Fix the greeting\nplease",
	attachments: [],
};
const read = (events: AgentEvent[]) => appendEvents(EMPTY_TRANSCRIPT, events);

describe("appendEvents", () => {
	it("shows a queued-message failure without ending the current turn", () => {
		const transcript = read([
			prompt,
			{ type: "queue.error", message: "The agent cannot take steering" },
		]);
		expect(transcript.running).toBe(true);
		expect(transcript.items.at(-1)).toMatchObject({
			kind: "error",
			message: "The agent cannot take steering",
		});
	});

	it("joins chunks across batches, keeping untouched items", () => {
		const first = read([prompt, { type: "message", text: "Hel" }]);
		const second = appendEvents(first, [{ type: "message", text: "lo" }]);
		expect(second.items[1]).toEqual({ key: 1, kind: "message", text: "Hello" });
		expect(second.items[0]).toBe(first.items[0]);
		expect(first.items[1]).toMatchObject({ text: "Hel" });
		expect(second.count).toBe(3);
	});

	it("keeps the items array when events do not change the transcript", () => {
		const first = read([prompt]);
		const second = appendEvents(first, [
			{ type: "agent.working", working: true },
		]);
		expect(second.items).toBe(first.items);
		const third = appendEvents(second, [{ type: "message", text: "Hello" }]);
		expect(third.items).not.toBe(second.items);
	});

	it("replaces a tool call's output with what an update names", () => {
		const { items } = read([
			{
				type: "tool.start",
				toolCallId: "run",
				title: "pnpm test",
				kind: "execute",
				status: "in_progress",
				output: [{ type: "text", text: "running" }],
			},
			{ type: "tool.update", toolCallId: "run", title: "pnpm run test" },
			{
				type: "tool.end",
				toolCallId: "run",
				status: "completed",
				output: [{ type: "text", text: "passed" }],
			},
		]);
		expect(items).toEqual([
			expect.objectContaining({
				title: "pnpm run test",
				tool: "execute",
				status: "completed",
				output: [{ type: "text", text: "passed" }],
			}),
		]);
	});

	it("takes a start for a new call, and stops calls left open", () => {
		const start: AgentEvent = {
			type: "tool.start",
			toolCallId: "run",
			title: "pnpm test",
			status: "in_progress",
		};
		const { items } = read([start, { type: "error", message: "gone" }, start]);
		expect(items).toEqual([
			expect.objectContaining({ status: "stopped" }),
			expect.objectContaining({ kind: "error" }),
			expect.objectContaining({ status: "in_progress" }),
		]);
	});

	it("shows how a turn ended only when the agent did not finish it", () => {
		const done = read([prompt, { type: "turn.end", stopReason: "end_turn" }]);
		const stopped = read([
			prompt,
			{ type: "turn.end", stopReason: "cancelled" },
		]);
		expect(done.items).toHaveLength(1);
		expect(done.running).toBe(false);
		expect(stopped.items.at(-1)).toMatchObject({
			kind: "stopped",
			reason: "cancelled",
		});
	});
});

describe("activityLabel", () => {
	const ended: AgentEvent = { type: "turn.end", stopReason: "end_turn" };
	const waiting: AgentEvent = {
		type: "agent.waiting",
		tasks: [
			{ id: "a", description: "Run the tests" },
			{ id: "b", description: "Build" },
		],
	};
	const working: AgentEvent = { type: "agent.working", working: true };

	it("says that the agent works, and what it waits on", () => {
		expect(activityLabel(read([prompt]))).toBe("Working");
		expect(activityLabel(read([prompt, ended]))).toBeUndefined();
		expect(activityLabel(read([prompt, waiting, ended]))).toBe(
			"Waiting on Run the tests and 1 more",
		);
		expect(activityLabel(read([prompt, ended, working, waiting]))).toBe(
			"Working, with Run the tests and 1 more in the background",
		);
	});

	it("starts a new message for what follows a turn", () => {
		const said: AgentEvent = { type: "message", text: "a" };
		const { items } = read([prompt, said, ended, working, said]);
		expect(items.filter(({ kind }) => kind === "message")).toHaveLength(2);
	});
});

describe("a restored chat", () => {
	it("closes an interrupted turn, leaving what it waited on unanswered", () => {
		const interrupted = read([
			prompt,
			{
				type: "permission",
				requestId: "0",
				toolCallId: "edit",
				title: "Edit",
				options: [],
			},
			{ type: "interrupted" },
		]);
		expect(interrupted.running).toBe(false);
		expect(interrupted.items.slice(1)).toEqual([
			expect.objectContaining({ kind: "permission", answer: null }),
			expect.objectContaining({ kind: "stopped", reason: "interrupted" }),
		]);
	});

	it("runs while its agent starts again, until the session opens", () => {
		const resuming = read([{ type: "resuming" }]);
		expect(resuming.running).toBe(true);
		expect(resuming.items).toEqual([{ key: 0, kind: "resumed" }]);
		const opened = appendEvents(resuming, [
			{ type: "capabilities", images: true },
		]);
		expect(opened.running).toBe(false);
		expect(opened.images).toBe(true);
	});
});

describe("issue drafts", () => {
	const draft = (id: string, replaces?: string): AgentEvent => ({
		type: "issueDraft",
		id,
		title: `Draft ${id}`,
		body: "",
		labels: [],
		assignee: null,
		fields: {},
		tracker: { name: "GitHub", repo: "acme/app", visibility: "private" },
		...(replaces === undefined ? {} : { replaces }),
	});
	const ended: AgentEvent = { type: "turn.end", stopReason: "end_turn" };
	const drafts = (events: AgentEvent[]) =>
		read(events).items.flatMap((item) =>
			item.kind === "issueDraft"
				? [[item.draft.id, item.number, item.of, item.outcome?.kind]]
				: [],
		);

	it("counts the drafts of each turn, and folds the decided and replaced", () => {
		expect(
			drafts([
				prompt,
				draft("1"),
				draft("2"),
				ended,
				prompt,
				{
					type: "issueDraft.resolved",
					id: "1",
					outcome: { kind: "replaced", by: "3" },
				},
				draft("3", "1"),
			]),
		).toEqual([
			["1", 1, 2, "replaced"],
			["2", 2, 2, undefined],
			["3", 1, 1, undefined],
		]);
	});

	it("asks for changes while one waits, and says how many wait", () => {
		const waiting = read([prompt, draft("1"), ended]);
		expect(promptPlaceholder(waiting)).toBe(
			"Ask for changes to the draft, or reply",
		);
		expect(activityLabel(waiting)).toBeUndefined();
		expect(draftsLabel(waiting)).toBe("Waiting for you · 1 draft");
		expect(draftsLabel(read([prompt, draft("1")]))).toBeUndefined();
		expect(promptPlaceholder(read([prompt, ended]))).toBe(
			"Message the agent. / for commands.",
		);
	});
});

describe("chatStatus and chatTitle", () => {
	const permission: AgentEvent = {
		type: "permission",
		requestId: "0",
		toolCallId: "edit",
		options: [],
	};

	it("needs you while a request waits, and errs after a failed turn", () => {
		expect(chatStatus(read([prompt, permission]))).toBe("needs you");
		expect(
			chatStatus(
				read([
					prompt,
					permission,
					{ type: "permission.resolved", requestId: "0", optionId: "a" },
				]),
			),
		).toBe("running");
		expect(chatStatus(read([prompt, { type: "error", message: "gone" }]))).toBe(
			"error",
		);
	});

	it("needs you while an issue draft waits, after its turn too", () => {
		const draft: AgentEvent = {
			type: "issueDraft",
			id: "1",
			title: "Snap to edges",
			body: "",
			labels: [],
			assignee: null,
			fields: {},
			tracker: { name: "GitHub", repo: "acme/app", visibility: "public" },
		};
		const ended: AgentEvent = { type: "turn.end", stopReason: "end_turn" };
		expect(chatStatus(read([prompt, draft, ended]))).toBe("needs you");
		expect(
			chatStatus(
				read([
					prompt,
					draft,
					ended,
					{
						type: "issueDraft.resolved",
						id: "1",
						outcome: { kind: "discarded" },
					},
				]),
			),
		).toBe("idle");
	});

	it("names a chat by the agent's title, else by the first prompt", () => {
		expect(chatTitle(EMPTY_TRANSCRIPT)).toBe("New chat");
		expect(chatTitle(read([prompt]))).toBe("Fix the greeting");
		expect(chatTitle(read([prompt, { type: "title", title: "Greet" }]))).toBe(
			"Greet",
		);
	});
});
