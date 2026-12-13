import { fuzzyMatch } from "@yaa/commands/fuzzy-match";
import type { PaletteSource } from "../palette/index.ts";
import type { ThemeChoice } from "./theme-choices.ts";

type ThemeSettings = {
	// The setting the picker sets: the theme, or the light one.
	key: "appearance.theme" | "appearance.lightTheme";
	choices: readonly ThemeChoice[];
	// Theme files that are not listed, and why.
	problems: readonly string[];
	// The chosen theme's id; undefined until the settings are read.
	current: string | undefined;
	set(key: string, value: unknown): void;
	preview(key: string, value: unknown): void;
	endPreview(key: string): void;
};

const kinds = { dark: "Dark", light: "Light" };

// The theme picker, as a step of the palette: the app wears the selected
// theme while it is open, and keeps the one accepted.
export const themeSource = ({
	key,
	choices,
	problems,
	current,
	set,
	preview,
	endPreview,
}: ThemeSettings): PaletteSource => ({
	label: "Select theme",
	placeholder:
		key === "appearance.lightTheme"
			? "Select a theme for light mode"
			: "Select a theme",
	...(problems.length === 0 ? {} : { notes: problems }),
	items: (query) =>
		// The id too, which spells names such as Frappé without accents.
		fuzzyMatch(
			query,
			choices,
			({ label, id, origin }) => `${label} ${id} ${origin}`,
		).map(({ id, label, origin, theme }) => ({
			id,
			label,
			detail:
				origin === "Built in"
					? kinds[theme.kind]
					: `${kinds[theme.kind]} · ${origin}`,
		})),
	empty: () => "No matching themes",
	preview: {
		...(current === undefined ? {} : { initial: current }),
		show: (item) => {
			if (item === undefined) endPreview(key);
			else preview(key, item.id);
		},
		end: () => endPreview(key),
	},
	accept: ({ id }) => set(key, id),
});
