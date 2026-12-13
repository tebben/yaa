import { describe, expect, it } from "vitest";
import { themeEntry } from "../themes.ts";

const origin = { kind: "app" as const };

describe("themeEntry", () => {
	it("reads a theme with its name and kind", () => {
		const entry = themeEntry(
			"app.dusk",
			origin,
			"/themes/dusk.json",
			JSON.stringify({
				name: "Dusk",
				kind: "dark",
				color: { surface: "#101010", state: { running: "#3070ff" } },
			}),
		);
		expect(entry).toEqual({
			id: "app.dusk",
			origin,
			file: "/themes/dusk.json",
			theme: {
				name: "Dusk",
				kind: "dark",
				color: { surface: "#101010", state: { running: "#3070ff" } },
			},
		});
	});

	it("says what is wrong with a file that is no theme", () => {
		const problem = (text: string | undefined) =>
			themeEntry("app.x", origin, "/x.json", text).problem;
		expect(problem("")).toBe("The file is empty");
		expect(problem("{")).toMatch(/JSON/);
		expect(problem(JSON.stringify({ kind: "dark", color: {} }))).toMatch(
			/^name: /,
		);
		expect(
			problem(JSON.stringify({ name: "X", kind: "dim", color: {} })),
		).toMatch(/^kind: /);
		expect(themeEntry("app.x", origin, "/x.json", "{").theme).toBeNull();
	});
});
