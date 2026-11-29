import * as z from "zod";
import { colorVariables, inGroup } from "../tokens/css-variables.ts";
import { tokenFile } from "../tokens/token-file.ts";

// A theme file: the tokens it sets over the base theme's, in the shape of
// docs/design/tokens.json.
const themeFile = z.strictObject({
	kind: z.enum(["dark", "light"]),
	shadow: tokenFile.shape.shadow.exactOptional(),
	color: tokenFile.shape.color,
});

export type Theme = {
	kind: "dark" | "light";
	// The CSS variables it sets, by name without the leading `--`.
	variables: Readonly<Record<string, string>>;
};

export const parseTheme = (json: unknown): Theme => {
	const { kind, shadow = {}, color } = themeFile.parse(json);
	return {
		kind,
		variables: Object.fromEntries(
			[...inGroup("shadow", shadow), ...colorVariables(color)].map(
				({ name, value }) => [name, value],
			),
		),
	};
};
