import { describe, expect, it } from "vitest";
import { filterOptions } from "../index.ts";

const options = [
	{ value: "APP", label: "Platform" },
	{ value: "WEB", label: "Website" },
];

describe("filterOptions", () => {
	it("keeps every option for no text", () => {
		expect(filterOptions(options, "  ")).toEqual(options);
	});

	it("matches the label or the value, case aside", () => {
		expect(filterOptions(options, "plat")).toEqual([options[0]]);
		expect(filterOptions(options, "web")).toEqual([options[1]]);
		expect(filterOptions(options, "zzz")).toEqual([]);
	});
});
