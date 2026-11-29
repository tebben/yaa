import SwatchBook from "@lucide/svelte/icons/swatch-book";
import type { Command } from "../commands/index.ts";
import type { PaletteSource } from "../palette/index.ts";
import type { SettingsController } from "./settings.svelte.ts";
import { themeSource } from "./theme-source.ts";

type SettingsCommandsOptions = {
	settings: SettingsController;
	// Shows the left menu, which lists the settings pages, and moves focus
	// into it once it is there.
	enterMenu(): void;
	// Moves focus back to where the app shows its projects.
	leave(): void;
	// Opens the palette on a list to pick from.
	pick(source: PaletteSource): void;
};

// Opening and closing the settings screen, where one key does both: each
// command holds only in its state. And picking a theme.
export const settingsCommands = ({
	settings,
	enterMenu,
	leave,
	pick,
}: SettingsCommandsOptions): Command[] => [
	{
		id: "settings.open",
		title: "Open settings",
		category: "Preferences",
		when: "!settings.open",
		run: () => {
			settings.show();
			enterMenu();
		},
	},
	{
		id: "settings.close",
		title: "Close settings",
		category: "Preferences",
		when: "settings.open",
		run: () => {
			settings.close();
			leave();
		},
	},
	{
		id: "theme.select",
		title: "Select theme",
		category: "Preferences",
		icon: SwatchBook,
		enabled: () => settings.saved !== undefined,
		run: () => {
			const current = settings.saved?.["appearance.theme"];
			pick(
				themeSource({
					current: typeof current === "string" ? current : undefined,
					set: settings.set,
					preview: settings.preview,
					endPreview: settings.endPreview,
				}),
			);
		},
	},
];
