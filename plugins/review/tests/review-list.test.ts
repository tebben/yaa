import type { Annotation } from "@yaa/contracts/annotations";
import { describe, expect, it } from "vitest";
import {
	agentStatus,
	applySuggestion,
	fileGroups,
	NO_FILTER,
	nextStep,
	nextUnread,
	shows,
	stateGroups,
} from "../review-list.ts";

const lines = (
	path: string,
	startLine: number,
	text = ["b"],
): Annotation["anchor"] => ({
	scope: "lines",
	path,
	source: "worktree",
	startLine,
	endLine: startLine + text.length - 1,
	snippet: { before: [], lines: text, after: [] },
});

let at = 0;
const make = (extra: Partial<Annotation>): Annotation => ({
	id: String(++at),
	anchor: lines("a.ts", 1),
	author: { kind: "agent", name: "Claude" },
	text: "Body",
	state: "open",
	stale: false,
	replies: [],
	pick: "no",
	unread: false,
	at,
	...extra,
});

describe("agentStatus without a review", () => {
	it("says an annotation sent to the chat is sent", () => {
		expect(agentStatus(make({ state: "sent" }), null)).toBe("sent");
		expect(agentStatus(make({}), null)).toBeUndefined();
	});
});

describe("the review list", () => {
	it("groups by what is left to do, Must first, the reviewers' threads apart", () => {
		const could = make({ finding: { axis: "spec", weight: "could" } });
		const bug = make({ finding: { axis: "correctness", weight: "must" } });
		const must = make({ finding: { axis: "spec", weight: "must" } });
		const sent = make({
			state: "sent",
			finding: { axis: "standards", weight: "could" },
		});
		const note = make({ author: { kind: "you" } });
		const theirs = make({ author: { kind: "reviewer", login: "ann" } });
		const fixed = make({ state: "resolved" });
		const groups = stateGroups([could, bug, must, sent, note, theirs, fixed]);
		expect(
			groups.map(({ key, items }) => [key, items.map(({ id }) => id)]),
		).toEqual([
			["open", [must.id, bug.id, could.id, sent.id, note.id]],
			["reviewers", [theirs.id]],
			["resolved", [fixed.id]],
			["dismissed", []],
		]);
		expect(stateGroups([fixed]).map(({ key }) => key)).toEqual([
			"open",
			"resolved",
			"dismissed",
		]);
		// What was published is the host's; a reviewer's thread, which has a
		// link to the host too, stays with the reviewers.
		const posted = make({ published: { url: "https://host/1" } });
		const linked = make({
			author: { kind: "reviewer", login: "ann" },
			published: { url: "https://host/2" },
		});
		expect(
			stateGroups([posted, linked]).map(({ key, items }) => [
				key,
				items.length,
			]),
		).toEqual([
			["open", 0],
			["reviewers", 1],
			["resolved", 0],
			["dismissed", 0],
			["published", 1],
		]);
	});

	it("narrows by axis and author, and by nothing at first", () => {
		const spec = make({ finding: { axis: "spec", weight: "must" } });
		const note = make({ author: { kind: "you" } });
		expect(shows(note, NO_FILTER)).toBe(true);
		expect(shows(note, { ...NO_FILTER, axes: new Set(["spec"]) })).toBe(false);
		expect(shows(spec, { ...NO_FILTER, axes: new Set(["spec"]) })).toBe(true);
		expect(shows(spec, { ...NO_FILTER, authors: new Set(["you"]) })).toBe(
			false,
		);
	});

	it("lists the changed files in the reading order, then the diff's", () => {
		const whole = make({ anchor: { scope: "change" } });
		const late = make({ anchor: lines("b.ts", 9) });
		const early = make({ anchor: lines("b.ts", 2), state: "resolved" });
		const elsewhere = make({ anchor: { scope: "file", path: "z.ts" } });
		const risky = { path: "b.ts", risk: "high" as const, summary: "Parses" };
		const groups = fileGroups(
			[whole, late, early, elsewhere],
			[risky],
			["a.ts", "b.ts"],
		);
		expect(
			groups.map(({ path, entry, items }) => [
				path,
				entry?.risk,
				items.map(({ id }) => id),
			]),
		).toEqual([
			[undefined, undefined, [whole.id]],
			["b.ts", "high", [early.id, late.id]],
			["a.ts", undefined, []],
			["z.ts", undefined, [elsewhere.id]],
		]);
	});

	it("says where a finding is with the agent", () => {
		const one = make({ state: "sent" });
		const idle = { queued: [], active: null };
		expect(agentStatus(make({}), idle)).toBeUndefined();
		expect(agentStatus(one, idle)).toBe("unconfirmed");
		expect(agentStatus(one, { ...idle, queued: [one.id] })).toBe("queued");
		expect(
			agentStatus(one, { ...idle, active: { action: "fix", ids: [one.id] } }),
		).toBe("fixing");
		expect(
			agentStatus(one, {
				queued: [one.id],
				active: { action: "verify", ids: [one.id] },
			}),
		).toBe("verifying");
	});

	it("says what the review needs next", () => {
		const open = make({ finding: { axis: "spec", weight: "must" } });
		const stuck = make({ state: "sent" });
		const done = make({ state: "resolved" });
		const review = {
			queued: [],
			active: null,
			agent: "Claude",
			summary: { verdict: "needsChanges" as const, text: "No" },
		};
		expect(nextStep([open, done], review)).toMatchObject({
			text: "1 finding to go through",
			working: false,
		});
		expect(nextStep([done], review).text).toBe("All findings handled");
		expect(nextStep([], review).text).toBe("No findings");
		expect(nextStep([open, stuck], review)).toEqual({
			text: "1 fix was not confirmed",
			working: false,
			unconfirmed: [stuck.id],
		});
		expect(
			nextStep([open, stuck], {
				...review,
				active: { action: "fix", ids: [stuck.id] },
			}),
		).toMatchObject({ text: "Claude is fixing 1 finding", working: true });
	});

	it("steps through the unread ones, wrapping", () => {
		const a = make({ unread: true });
		const b = make({});
		const c = make({ unread: true });
		expect(nextUnread([a, b, c], a.id, 1)).toBe(c);
		expect(nextUnread([a, b, c], c.id, 1)).toBe(a);
		expect(nextUnread([a, b, c], a.id, -1)).toBe(c);
		expect(nextUnread([b], undefined, 1)).toBeUndefined();
	});

	it("applies a suggested change only where its lines still are", () => {
		const one = make({
			anchor: lines("a.ts", 2, ["two", "three"]),
			finding: { axis: "standards", weight: "could", suggestion: "2\n3\n3.5" },
		});
		expect(applySuggestion("one\ntwo\nthree\nfour", one)).toBe(
			"one\n2\n3\n3.5\nfour",
		);
		expect(applySuggestion("one\nTWO\nthree\nfour", one)).toBeUndefined();
	});
});
