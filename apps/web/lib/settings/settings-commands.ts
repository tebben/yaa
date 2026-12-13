import SwatchBook from "@lucide/svelte/icons/swatch-book";
import type { Command } from "../commands/index.ts";
import type { PaletteSource } from "../palette/index.ts";
import type { SettingsController } from "./settings.svelte.ts";
import { themeSource } from "./theme-source.ts";

type SettingsCommandsOptions = {
	settings: SettingsController;
	// Switches to Settings, shows the left menu, and focuses it.
	openSettings(): void;
	// Returns from Settings to the previous section.
	closeSettings(): void;
	canFocusMenu(): boolean;
	focusMenu(): void;
	// Opens the palette on a list to pick from.
	pick(source: PaletteSource): void;
};

// Opening and closing the settings section, where one key does both: each
// command holds only in its state. And picking a theme.
export const settingsCommands = ({
	settings,
	openSettings,
	closeSettings,
	canFocusMenu,
	focusMenu,
	pick,
}: SettingsCommandsOptions): Command[] => [
	{
		id: "settings.open",
		title: "Open settings",
		category: "Preferences",
		when: "section.id != settings",
		run: () => {
			settings.show();
			openSettings();
		},
	},
	{
		id: "settings.close",
		title: "Close settings",
		category: "Preferences",
		when: "section.id == settings",
		run: closeSettings,
	},
	{
		id: "settings.focusMenu",
		when: "section.id == settings && focus.region == dock && !inputFocus",
		enabled: canFocusMenu,
		run: focusMenu,
	},
	{
		id: "theme.select",
		title: "Select theme",
		category: "Preferences",
		icon: SwatchBook,
		enabled: () => settings.saved !== undefined,
		// Lists the theme files anew first, so a file just saved is there.
		run: () =>
			void settings.themes.read().then(() => {
				const key = settings.themeKey;
				const current = settings.saved?.[key];
				pick(
					themeSource({
						key,
						choices: settings.themes.choices,
						problems: settings.themes.problems,
						current: typeof current === "string" ? current : undefined,
						set: settings.set,
						preview: settings.preview,
						endPreview: settings.endPreview,
					}),
				);
			}),
	},
];
