import { type ThemeTokens, themeTokens } from "@yaa/contracts/themes";
import { tokenValues } from "../../tokens.ts";
import { colorVariables, inGroup } from "../tokens/css-variables.ts";

export type Theme = {
	kind: "dark" | "light";
	// The CSS variables it sets, by name without the leading `--`.
	variables: Readonly<Record<string, string>>;
};

// The theme a theme file's tokens make: the variables it sets over the base
// theme's.
export const themeOf = ({ kind, shadow = {}, color }: ThemeTokens): Theme => ({
	kind,
	variables: Object.fromEntries(
		[...inGroup("shadow", shadow), ...colorVariables(color)].map(
			({ name, value }) => [name, value],
		),
	),
});

export const parseTheme = (json: unknown): Theme =>
	themeOf(themeTokens.parse(json));

// The variables a theme sets that are no token, such as a misspelled name,
// which nothing reads.
export const unknownTokens = ({ variables }: Theme): string[] =>
	Object.keys(variables).filter((name) => !(name in tokenValues));
