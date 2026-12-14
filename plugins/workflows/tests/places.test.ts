import { describe, expect, it } from "vitest";
import { type Place, placePath, workflowsLink } from "../places.ts";

describe("workflowsLink", () => {
	it("reads back the path of every place the section shows", () => {
		const places: Place[] = [
			{ kind: "inbox" },
			{ kind: "inbox", run: "r1" },
			{ kind: "runs" },
			{ kind: "runs", run: "r/2" },
			{ kind: "triggers" },
			{ kind: "bots" },
			{ kind: "bot" },
			{ kind: "bot", id: "b1" },
			{ kind: "workflow", file: "/home/me/.yaa/workflows/ship.yaml" },
		];
		for (const place of places) {
			expect(workflowsLink(placePath(place))).toEqual({ kind: "place", place });
		}
	});

	it("reads a Notify step's link to a run, and refuses other paths", () => {
		expect(workflowsLink("run/r%201")).toEqual({ kind: "run", run: "r 1" });
		expect(workflowsLink("run")).toBeUndefined();
		expect(workflowsLink("workflow")).toBeUndefined();
		expect(workflowsLink("triggers/x")).toBeUndefined();
		expect(workflowsLink("inbox/r1/extra")).toBeUndefined();
		expect(workflowsLink("nowhere")).toBeUndefined();
	});
});
