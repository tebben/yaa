import { describe, expect, it } from "vitest";
import { prefill, titleFromBranch } from "../prefill.ts";

describe("titleFromBranch", () => {
	it("reads the last part as words", () => {
		expect(titleFromBranch("feat/parse-blocks")).toBe("Parse blocks");
		expect(titleFromBranch("fix_tile_cache")).toBe("Fix tile cache");
		expect(titleFromBranch("main")).toBe("Main");
	});
});

describe("prefill", () => {
	it("takes the subject of a single commit", () => {
		expect(prefill(["feat: parse"], "feat-parser")).toEqual({
			title: "feat: parse",
			description: "",
		});
	});

	it("lists several commits under the branch's name", () => {
		expect(prefill(["feat: a", "fix: b"], "feat-parser")).toEqual({
			title: "Feat parser",
			description: "- feat: a\n- fix: b",
		});
	});

	it("starts empty without commits", () => {
		expect(prefill([], "x").description).toBe("");
	});
});
