import { defaultOverviewColumns } from "@yaa/web/overview-layout";
import { describe, expect, it } from "vitest";

describe("default overview layout", () => {
	it("places Worktrees on the left and Usage over Git graph on the right", () => {
		expect(defaultOverviewColumns).toEqual([
			{ width: 65, panels: [{ kind: "usage.worktrees", height: 1 }] },
			{
				width: 35,
				panels: [
					{ kind: "usage", height: 45 },
					{ kind: "git.graph", height: 55 },
				],
			},
		]);
	});
});
