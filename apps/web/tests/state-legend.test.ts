import { worktreeState } from "@yaa/contracts/worktree-state";
import { describe, expect, it } from "vitest";
import { legendPick } from "../state-legend.ts";

const ids = (current: Parameters<typeof legendPick>[0]) =>
	legendPick(current)
		.items("")
		.map(({ id }) => id);

describe("the worktree states legend", () => {
	it("lists every state once, in the order a worktree shows them", () => {
		expect(ids(undefined)).toEqual(worktreeState.options);
	});

	it("puts the state the open worktree shows first", () => {
		expect(ids("unread")).toEqual([
			"unread",
			...worktreeState.options.filter((state) => state !== "unread"),
		]);
	});

	it("gives each state its glyph, name and meaning", () => {
		const [first] = legendPick("done").items("");
		expect(first).toMatchObject({
			id: "done",
			state: "done",
			label: "Ready to finish",
		});
		expect(first?.detail).toContain("marked done");
	});
});
