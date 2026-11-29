import { describe, expect, it } from "vitest";
import { themes } from "../themes.ts";
import { tokenValues } from "../tokens.ts";

// What Monaco takes, besides CSS.
const COLOUR = /^(?:#[0-9a-f]{6}|rgba\(\d+, \d+, \d+, [\d.]+\))$/;

// The tokens a theme has to set: the file icons' are for light themes only,
// as the set's own colours suit a dark one.
const required = Object.keys(tokenValues).filter(
	(name) => name.startsWith("color-") && !name.startsWith("color-file-icon-"),
);

describe.each(Object.entries(themes))("%s", (id, { kind, variables }) => {
	it("sets only tokens, as colours the editor can use", () => {
		for (const [name, value] of Object.entries(variables)) {
			expect(Object.keys(tokenValues), name).toContain(name);
			if (name.startsWith("color-")) expect(value, name).toMatch(COLOUR);
		}
	});

	// The yaa theme is the base itself.
	it.skipIf(id === "yaa")("sets every colour of its own", () => {
		expect(Object.keys(variables)).toEqual(expect.arrayContaining(required));
		if (kind === "light") {
			expect(Object.keys(variables)).toEqual(
				expect.arrayContaining(
					Object.keys(tokenValues).filter(
						(name) =>
							name.startsWith("color-file-icon-") || name === "shadow-overlay",
					),
				),
			);
		}
	});
});
