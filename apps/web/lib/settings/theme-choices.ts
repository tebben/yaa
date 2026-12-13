import { themeChoices as builtIn } from "@yaa/contracts/settings";
import type { ThemeEntry } from "@yaa/contracts/themes";
import { type Theme, themeOf, themes, unknownTokens } from "@yaa/ui/themes";

// A theme the app can wear, and where it comes from.
export type ThemeChoice = {
	id: string;
	label: string;
	// Built in, App, the project's name, or the plugin's id.
	origin: string;
	theme: Theme;
};

export type ThemeChoices = {
	choices: readonly ThemeChoice[];
	// What is wrong with each theme file that is not listed, or names tokens
	// yaa does not have, in a line each.
	problems: readonly string[];
};

const originOf = (entry: ThemeEntry): string => {
	switch (entry.origin.kind) {
		case "app":
			return "App";
		case "project":
			return entry.origin.projectName;
		case "plugin":
			return entry.origin.plugin;
	}
};

// The built-in themes, then the ones core read from files
// (docs/spec/01-ui-layout-theming.md, Theming).
export const themeChoicesOf = (
	entries: readonly ThemeEntry[],
): ThemeChoices => {
	const choices: ThemeChoice[] = builtIn.map(({ value, label }) => ({
		id: value,
		label,
		origin: "Built in",
		theme: themes[value],
	}));
	const problems: string[] = [];
	for (const entry of entries) {
		if (entry.theme === null) {
			problems.push(`${entry.file}: ${entry.problem ?? "not a theme"}`);
			continue;
		}
		const theme = themeOf(entry.theme);
		const unknown = unknownTokens(theme);
		if (unknown.length > 0) {
			problems.push(
				`${entry.file}: no such token ${unknown.map((name) => `--${name}`).join(", ")}`,
			);
		}
		choices.push({
			id: entry.id,
			label: entry.theme.name,
			origin: originOf(entry),
			theme,
		});
	}
	return { choices, problems };
};

// The setting a theme picker sets: the light theme while the app follows the
// system and the system is light, otherwise the theme.
export const themeKey = (
	followSystem: boolean,
	systemDark: boolean,
): "appearance.theme" | "appearance.lightTheme" =>
	followSystem && !systemDark ? "appearance.lightTheme" : "appearance.theme";

// A theme setting's list: each theme, named with where it comes from unless
// built in, and the chosen id when no theme has it, such as a file since
// removed, which the app shows the base theme for.
export const themeOptions = (
	{ choices, ready }: { choices: readonly ThemeChoice[]; ready: boolean },
	chosen: string,
): { value: string; label: string }[] => [
	...choices.map(({ id, label, origin }) => ({
		value: id,
		label: origin === "Built in" ? label : `${label} (${origin})`,
	})),
	...(!ready || choices.some(({ id }) => id === chosen)
		? []
		: [{ value: chosen, label: `${chosen} (not found, showing yaa)` }]),
];
