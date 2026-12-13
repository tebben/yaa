import type { TriggerEntry } from "@yaa/contracts/workflow-run";
import { describe, expect, it } from "vitest";
import {
	armState,
	describeTrigger,
	eventLine,
	outcomeLine,
} from "../triggers.ts";

// No plugin is loaded.
const NONE = { steps: [], events: [], views: [] };

const entry = (over: Partial<TriggerEntry>): TriggerEntry => ({
	project: "p",
	scope: "project",
	workflow: "w",
	name: "W",
	triggers: [],
	armed: false,
	pushWithoutAsking: false,
	disarmedByChange: false,
	blocked: null,
	next: null,
	lastFired: null,
	...over,
});

describe("triggers in words", () => {
	it("says when each fires", () => {
		expect(
			describeTrigger(
				{
					type: "schedule",
					at: "09:30",
					days: ["mon", "fri"],
					catchUp: false,
				},
				NONE,
			),
		).toBe("Mon, Fri at 09:30");
		expect(describeTrigger({ type: "interval", minutes: 120 }, NONE)).toBe(
			"Every 2 h",
		);
		expect(
			describeTrigger(
				{
					type: "event",
					event: "worktree.created",
					when: { path: "event.issue", op: "truthy" },
				},
				NONE,
			),
		).toBe("When a worktree is made, if issue is set");
		expect(
			describeTrigger(
				{ type: "event", event: "hello.greeted" },
				{
					...NONE,
					events: [
						{
							name: "hello.greeted",
							plugin: "hello",
							title: "a greeting is sent",
							description: "",
						},
					],
				},
			),
		).toBe("When a greeting is sent");
	});

	it("says where an entry stands, a changed file before a block", () => {
		expect(armState(entry({ armed: true })).label).toBe("Armed");
		expect(
			armState(entry({ disarmedByChange: true, blocked: "Fix it" })).tone,
		).toBe("warn");
		expect(armState(entry({})).label).toBe("Not armed");
	});

	it("names what an event was about and what it led to", () => {
		expect(
			eventLine({
				type: "worktree.created",
				project: "p",
				worktree: "w",
				branch: "fix",
				issue: { tracker: "t", key: "#3", title: "x", url: "" },
			}),
		).toBe("fix from #3");
		expect(
			outcomeLine({
				workflow: "w",
				name: "W",
				project: "p",
				run: null,
				skipped: "busy",
			}),
		).toBe("W skipped: busy");
	});
});
