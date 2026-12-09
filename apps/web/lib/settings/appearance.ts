import type { CoreSettings } from "@yaa/contracts/settings";
import { fontStack } from "@yaa/ui";
import { type Theme, themes } from "@yaa/ui/themes";
import { tokenValues } from "@yaa/ui/tokens";

export type AppearanceSettings = Pick<
	CoreSettings,
	| "appearance.theme"
	| "appearance.customAccent"
	| "appearance.accent"
	| "appearance.monoFileIcons"
	| "appearance.textSize"
	| "appearance.uiFont"
	| "appearance.codeFont"
	| "appearance.panelGap"
	| "appearance.panelRadius"
	| "appearance.focusEdge"
	| "appearance.dimInactive"
>;

const channels = (hex: string) =>
	[1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16));

// `color` laid over `base` at `amount`, as #rrggbb.
export const mixColors = (color: string, base: string, amount: number) =>
	`#${channels(color)
		.map((channel, index) => {
			const under = channels(base)[index] ?? 0;
			return Math.round(under + (channel - under) * amount)
				.toString(16)
				.padStart(2, "0");
		})
		.join("")}`;

// How much of the accent the yaa theme's accent-soft and focus colours
// hold over the surface; a custom accent gets its own at the same strength.
const SOFT = 0.11;
const FOCUS = 0.59;

// The tokens the text size scales: the type's lengths. A line height that is
// a ratio, such as prose's, follows its text's size by itself.
const scaled = Object.entries(tokenValues).filter(
	([name, value]) =>
		(name.startsWith("text-") || name.startsWith("leading-")) &&
		value.endsWith("px"),
);

const fileIconTokens = Object.keys(tokenValues).filter((name) =>
	name.startsWith("color-file-icon-"),
);

const px = (value: number) => `${Number(value.toFixed(2))}px`;

// The CSS variables the appearance settings set over the base tokens
// (docs/spec/01-ui-layout-theming.md), by name without the leading `--`: the
// chosen theme's, then the other settings' over those. A setting left at
// "the theme's", such as an empty font, sets none.
export const appearanceVariables = (
	settings: AppearanceSettings,
): Record<string, string> => {
	const theme: Theme = themes[settings["appearance.theme"]];
	const variables: Record<string, string> = {
		...theme.variables,
		// Not a token: styles.css gives the page the theme's colour scheme.
		"theme-scheme": theme.kind,
		"spacing-panel-gap": px(settings["appearance.panelGap"]),
		// Not a token: dock.css draws a line between panels with no gap.
		"dock-separator":
			settings["appearance.panelGap"] === 0
				? "color-mix(in srgb, var(--color-border) 75%, transparent)"
				: "transparent",
		"radius-panel": px(settings["appearance.panelRadius"]),
		// Not a token: dock.css fades the grid's panels without focus.
		"dock-inactive-opacity": String(
			Number((1 - settings["appearance.dimInactive"] / 100).toFixed(2)),
		),
		"spacing-focus-side":
			settings["appearance.focusEdge"] === "top"
				? "0px"
				: tokenValues["spacing-focus-side"],
	};
	const scale = settings["appearance.textSize"] / 100;
	for (const [name, value] of scaled) {
		variables[name] = px(Number.parseFloat(value) * scale);
	}
	if (settings["appearance.uiFont"].trim() !== "") {
		variables["font-sans"] = fontStack(
			settings["appearance.uiFont"],
			tokenValues["font-sans"],
		);
	}
	if (settings["appearance.codeFont"].trim() !== "") {
		variables["font-mono"] = fontStack(
			settings["appearance.codeFont"],
			tokenValues["font-mono"],
		);
	}
	if (settings["appearance.customAccent"]) {
		const accent = settings["appearance.accent"];
		const surface =
			theme.variables["color-surface"] ?? tokenValues["color-surface"];
		variables["color-accent"] = accent;
		variables["color-accent-soft"] = mixColors(accent, surface, SOFT);
		variables["color-focus"] = mixColors(accent, surface, FOCUS);
	}
	if (settings["appearance.monoFileIcons"]) {
		for (const name of fileIconTokens) {
			variables[name] = "var(--color-text-muted)";
		}
	}
	return variables;
};
