import { describe, expect, it } from "vitest";
import { type Theme, themes } from "../themes.ts";
import { tokenValues } from "../tokens.ts";

// What code that reads a colour outside CSS, such as the terminal, takes.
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

const linearChannel = (hex: string, start: number) => {
	const channel = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
	return channel <= 0.04045
		? channel / 12.92
		: ((channel + 0.055) / 1.055) ** 2.4;
};

const luminance = (hex: string) =>
	0.2126 * linearChannel(hex, 1) +
	0.7152 * linearChannel(hex, 3) +
	0.0722 * linearChannel(hex, 5);

const contrastRatio = (foreground: string, background: string) => {
	const foregroundLuminance = luminance(foreground);
	const backgroundLuminance = luminance(background);
	const lighter = Math.max(foregroundLuminance, backgroundLuminance);
	const darker = Math.min(foregroundLuminance, backgroundLuminance);
	return (lighter + 0.05) / (darker + 0.05);
};

const darkThemes: readonly (readonly [string, Theme])[] = Object.entries(
	themes,
).filter(([, { kind }]) => kind === "dark");

it.each(darkThemes)(
	"%s has readable body and muted text",
	(id, { variables }) => {
		const surface = variables["color-surface"] ?? tokenValues["color-surface"];
		const text = variables["color-text"] ?? tokenValues["color-text"];
		const muted =
			variables["color-text-muted"] ?? tokenValues["color-text-muted"];
		if (!surface || !text || !muted)
			throw new Error(`Missing text tokens for ${id}`);

		expect(contrastRatio(text, surface)).toBeGreaterThanOrEqual(4.5);
		expect(contrastRatio(muted, surface)).toBeGreaterThanOrEqual(4.5);
	},
);
