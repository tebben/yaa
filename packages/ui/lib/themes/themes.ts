import ayuDark from "./ayu-dark.json" with { type: "json" };
import catppuccinFrappe from "./catppuccin-frappe.json" with { type: "json" };
import catppuccinLatte from "./catppuccin-latte.json" with { type: "json" };
import catppuccinMacchiato from "./catppuccin-macchiato.json" with {
	type: "json",
};
import catppuccinMocha from "./catppuccin-mocha.json" with { type: "json" };
import everforestDark from "./everforest-dark.json" with { type: "json" };
import gruvboxDark from "./gruvbox-dark.json" with { type: "json" };
import kanagawaDragon from "./kanagawa-dragon.json" with { type: "json" };
import kanagawaWave from "./kanagawa-wave.json" with { type: "json" };
import oneDarkPro from "./one-dark-pro.json" with { type: "json" };
import rosePine from "./rose-pine.json" with { type: "json" };
import { parseTheme, type Theme } from "./theme-file.ts";
import tokyoNight from "./tokyo-night.json" with { type: "json" };
import yaaLight from "./yaa-light.json" with { type: "json" };

export type { Theme } from "./theme-file.ts";

// The themes yaa ships, by the id the `appearance.theme` setting stores. The
// yaa theme is the tokens themselves, so it overrides none.
export const themes = {
	yaa: { kind: "dark", variables: {} },
	"yaa-light": parseTheme(yaaLight),
	"ayu-dark": parseTheme(ayuDark),
	"tokyo-night": parseTheme(tokyoNight),
	"catppuccin-latte": parseTheme(catppuccinLatte),
	"catppuccin-frappe": parseTheme(catppuccinFrappe),
	"catppuccin-macchiato": parseTheme(catppuccinMacchiato),
	"catppuccin-mocha": parseTheme(catppuccinMocha),
	"rose-pine": parseTheme(rosePine),
	"gruvbox-dark": parseTheme(gruvboxDark),
	"kanagawa-wave": parseTheme(kanagawaWave),
	"kanagawa-dragon": parseTheme(kanagawaDragon),
	"everforest-dark": parseTheme(everforestDark),
	"one-dark-pro": parseTheme(oneDarkPro),
} satisfies Record<string, Theme>;
