import type { Annotation } from "@yaa/contracts/annotations";
import { describe, expect, it } from "vitest";
import {
	cardActions,
	chooseFilter,
	filterItems,
	footItems,
	NO_FILTER,
} from "../review-list.ts";

const make = (extra: Partial<Annotation> = {}): Annotation => ({
	id: "1",
	anchor: { scope: "change" },
	author: { kind: "agent", name: "Claude" },
	text: "Body",
	state: "open",
	stale: false,
	replies: [],
	pick: "no",
	unread: false,
	at: 1,
	finding: { axis: "correctness", weight: "must" },
	...extra,
});
const values = (items: readonly { value: string }[]) =>
	items.map(({ value }) => value);

describe("cardActions", () => {
	it("leads with Fix on the user's own branch", () => {
		const actions = cardActions(make(), { own: true }, undefined);
		expect(actions).toMatchObject({
			fix: "button",
			dismiss: "Dismiss",
			include: false,
			waiting: undefined,
		});
		expect(values(actions.more)).toEqual(["resolve", "pick", "copy"]);
	});

	it("leads with including it on someone else's change", () => {
		const actions = cardActions(
			make({ finding: { axis: "spec", weight: "could", suggestion: "x" } }),
			{ own: false },
			undefined,
		);
		expect(actions).toMatchObject({
			include: true,
			fix: "menu",
			apply: "menu",
		});
		expect(values(actions.more)).toEqual(["fix", "apply", "resolve", "copy"]);
	});

	it("says where a sent finding is, and offers to verify one not confirmed", () => {
		const sent = make({ state: "sent" });
		const fixing = cardActions(sent, { own: true }, "fixing");
		expect(fixing).toMatchObject({ fix: undefined, verify: false });
		expect(fixing.waiting).toBe("The agent is fixing it.");
		const left = cardActions(sent, { own: true }, "unconfirmed");
		expect(left.verify).toBe(true);
		expect(left.waiting).toContain("has not confirmed");
	});

	it("offers the way back from done", () => {
		expect(
			cardActions(make({ state: "resolved" }), { own: true }, undefined),
		).toMatchObject({ reopen: true, dismiss: undefined, fix: undefined });
		expect(
			cardActions(make({ state: "dismissed" }), { own: true }, undefined)
				.dismiss,
		).toBe("Restore");
	});

	it("edits and deletes the user's own note, and does not dismiss it", () => {
		const actions = cardActions(
			make({ author: { kind: "you" }, finding: undefined }),
			null,
			undefined,
		);
		expect(actions.dismiss).toBeUndefined();
		expect(values(actions.more)).toContain("delete");
	});
});

describe("the filter's menu", () => {
	const count = { axis: () => 2, author: () => 1 };

	it("ticks what narrows the list and offers the way back", () => {
		expect(values(filterItems(NO_FILTER, count))).not.toContain("clear");
		const spec = chooseFilter(NO_FILTER, "axis:spec");
		expect([...spec.axes]).toEqual(["spec"]);
		const items = filterItems(spec, count);
		expect(items[0]).toMatchObject({ label: "✓ Spec", detail: "2" });
		expect(chooseFilter(spec, "clear")).toBe(NO_FILTER);
		expect(chooseFilter(spec, "axis:spec").axes.size).toBe(0);
	});
});

describe("footItems", () => {
	it("offers fixing everything only on the user's own branch with findings open", () => {
		const open = { findings: 2, reviewerThreads: 0 };
		expect(values(footItems({ own: true, request: null }, open))).toContain(
			"fixAll",
		);
		expect(
			values(footItems({ own: false, request: null }, open)),
		).not.toContain("fixAll");
		expect(
			values(footItems({ own: true, request: null }, { ...open, findings: 0 })),
		).not.toContain("fixAll");
	});
});
