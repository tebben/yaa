import {
	type WorkflowDefinitionIn,
	type WorkflowTrigger,
	workflowDefinition,
} from "@yaa/contracts/workflow";
import { describe, expect, it } from "vitest";

// No plugin is loaded.
const check = (data: unknown) =>
	checkDefinition(data, { steps: [], events: [], views: [] });

import {
	checkDefinition,
	inputsFromText,
	nextFire,
	scheduleDue,
	triggeredInputs,
	triggerMatches,
} from "../workflows.ts";

const at = (day: number, hours: number, minutes = 0) =>
	new Date(2026, 11, day, hours, minutes).getTime();

describe("schedules", () => {
	// 2026-12-14 is a Monday.
	it("fires at the next local time on an allowed day", () => {
		const weekdays: WorkflowTrigger = {
			type: "schedule",
			at: "09:30",
			days: ["mon", "fri"],
			catchUp: false,
		};
		expect(nextFire(weekdays, at(14, 8))).toBe(at(14, 9, 30));
		expect(nextFire(weekdays, at(14, 9, 30))).toBe(at(18, 9, 30));
		expect(nextFire({ type: "interval", minutes: 30 }, at(14, 8))).toBe(
			at(14, 8, 30),
		);
	});

	it("skips a time missed while yaa was closed, unless it catches up", () => {
		const daily = { type: "schedule", at: "09:00", catchUp: false } as const;
		expect(scheduleDue(daily, at(13, 10), at(14, 8))).toBe("wait");
		expect(scheduleDue(daily, at(13, 10), at(14, 9, 2))).toBe("fire");
		expect(scheduleDue(daily, at(13, 10), at(14, 12))).toBe("missed");
		expect(
			scheduleDue({ ...daily, catchUp: true }, at(13, 10), at(14, 12)),
		).toBe("fire");
	});
});

const issueRef = { tracker: "gh", key: "#4", title: "Fix", url: "u" };

const define = (definition: WorkflowDefinitionIn) =>
	workflowDefinition.parse(definition);

const status = define({
	id: "status",
	name: "Status",
	inputs: {
		issue: { type: "issue", title: "Issue" },
		project: { type: "project", title: "Project" },
		note: { type: "text", title: "Note", default: "hi" },
	},
	triggers: [
		{
			type: "event",
			event: "worktree.created",
			when: { path: "event.issue", op: "truthy" },
		},
	],
	start: "move",
	steps: {
		move: {
			type: "issue.move",
			with: { key: "{{ inputs.issue.key }}", to: "In progress" },
		},
	},
});

describe("event triggers", () => {
	const created = (issue: typeof issueRef | null) =>
		({
			type: "worktree.created",
			project: "p",
			worktree: "w1",
			branch: "fix",
			issue,
		}) as const;

	it("match their event and its condition", () => {
		const [trigger] = status.triggers;
		if (trigger === undefined) throw new Error();
		expect(triggerMatches(trigger, created(issueRef))).toBe(true);
		expect(triggerMatches(trigger, created(null))).toBe(false);
		expect(
			triggerMatches(trigger, {
				type: "issue.assigned",
				project: "p",
				issue: issueRef,
			}),
		).toBe(false);
	});

	it("fill the project and what the event names", () => {
		expect(triggeredInputs(status, "p", created(issueRef))).toEqual({
			inputs: {
				issue: { kind: "issue", ...issueRef },
				project: { kind: "project", id: "p" },
			},
		});
		expect(triggeredInputs(status, "p", created(null))).toEqual({
			problem: "The event has no issue for Issue",
		});
	});

	it("are checked: inputs they cannot fill, defaults, and what `when` reads", () => {
		const messages = check({
			id: "bad",
			name: "Bad",
			inputs: {
				change: { type: "change", title: "Change" },
				note: { type: "text", title: "Note" },
			},
			triggers: [
				{ type: "schedule", at: "09:00" },
				{
					type: "event",
					event: "issue.assigned",
					when: { path: "inputs.note", op: "truthy" },
				},
			],
			start: "a",
			steps: { a: { type: "notify", with: { title: "x" } } },
		}).problems.map(({ message }) => message);
		expect(messages).toEqual([
			"Trigger 1 (schedule) cannot fill the change input Change",
			"Trigger 1 (schedule) needs a default for Note",
			"Trigger 2 (issue.assigned) cannot fill the change input Change",
			"Trigger 2 (issue.assigned) needs a default for Note",
			"Trigger 2 (issue.assigned) reads inputs.note; its condition reads only event",
		]);
	});
});

describe("inputs from text", () => {
	it("reads keys and numbers, then falls back to what the starter has", () => {
		const child = define({
			id: "child",
			name: "Child",
			inputs: {
				issue: { type: "issue", title: "Issue" },
				change: { type: "change", title: "Change" },
				worktree: { type: "worktree", title: "Worktree" },
				agent: {
					type: "agent",
					title: "Agent",
					default: { provider: "x", permissionMode: "risky" },
				},
				mode: { type: "choice", title: "Mode", options: ["a", "b"] },
			},
			start: "a",
			steps: { a: { type: "notify", with: { title: "x" } } },
		});
		const agent = {
			kind: "agent",
			agent: { provider: "y", permissionMode: "ask" },
		} as const;
		expect(
			inputsFromText(
				child,
				{ change: "#12", mode: "b" },
				{
					project: "p",
					worktree: "w1",
					inputs: [{ kind: "issue", ...issueRef }],
					named: { agent },
				},
			),
		).toEqual({
			issue: { kind: "issue", ...issueRef },
			change: { kind: "change", number: 12 },
			worktree: { kind: "worktree", id: "w1" },
			agent,
			mode: { kind: "text", text: "b" },
		});
	});
});
