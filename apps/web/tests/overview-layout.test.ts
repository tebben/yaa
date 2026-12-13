import {
	defaultOverviewColumns,
	overviewColumns,
} from "@yaa/web/overview-layout";
import { describe, expect, it } from "vitest";

describe("default overview layout", () => {
	it("places Workflows over Worktrees on the left and Usage over Git graph on the right", () => {
		expect(defaultOverviewColumns).toEqual([
			{
				width: 65,
				panels: [
					{ kind: "workflows", height: 50 },
					{ kind: "usage.worktrees", height: 50 },
				],
			},
			{
				width: 35,
				panels: [
					{ kind: "usage", height: 45 },
					{ kind: "git.graph", height: 55 },
				],
			},
		]);
	});

	it("puts the chosen issue tracker's panel under Worktrees", () => {
		expect(overviewColumns(undefined)).toBe(defaultOverviewColumns);
		expect(overviewColumns("issues")).toEqual([
			{
				width: 65,
				panels: [
					{ kind: "workflows", height: 40 },
					{ kind: "usage.worktrees", height: 30 },
					{ kind: "issues", height: 30 },
				],
			},
			defaultOverviewColumns[1],
		]);
	});
});
