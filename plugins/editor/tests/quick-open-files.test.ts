import { describe, expect, it } from "vitest";
import { listedFiles } from "../quick-open-files.ts";

describe("listedFiles", () => {
	const files = ["a.ts", ".env", "x/.cache/b", "x/c.ts"];

	it("leaves hidden and ignored files out as the toggles say", () => {
		expect(
			listedFiles(files, ["dist/a.js"], { hidden: false, ignored: false }),
		).toEqual(["a.ts", "x/c.ts"]);
		expect(
			listedFiles(files, ["dist/a.js"], { hidden: true, ignored: true }),
		).toEqual([...files, "dist/a.js"]);
	});
});
