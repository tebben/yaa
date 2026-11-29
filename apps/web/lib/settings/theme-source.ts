import { fuzzyMatch } from "@yaa/commands/fuzzy-match";
import { themeChoices } from "@yaa/contracts/settings";
import { themes } from "@yaa/ui/themes";
import type { PaletteSource } from "../palette/index.ts";

const KEY = "appearance.theme";

type ThemeSettings = {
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
	current,
	set,
	preview,
	endPreview,
}: ThemeSettings): PaletteSource => ({
	label: "Select theme",
	placeholder: "Select a theme",
	items: (query) =>
		// The id too, which spells names such as Frappé without accents.
		fuzzyMatch(
			query,
			themeChoices,
			({ label, value }) => `${label} ${value}`,
		).map(({ value, label }) => ({
			id: value,
			label,
			detail: kinds[themes[value].kind],
		})),
	empty: () => "No matching themes",
	preview: {
		...(current === undefined ? {} : { initial: current }),
		show: (item) => {
			if (item === undefined) endPreview(KEY);
			else preview(KEY, item.id);
		},
		end: () => endPreview(KEY),
	},
	accept: ({ id }) => set(KEY, id),
});
