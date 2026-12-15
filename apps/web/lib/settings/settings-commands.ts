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

// While the settings screen has the focus and no text field does.
const SCREEN = "section.id == settings && focus.region == dock && !inputFocus";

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
	// The settings screen's scope, while it has focus; a scope's key again
	// opens the list to pick another project or worktree.
	...(["app", "project", "worktree"] as const).map(
		(scope): Command => ({
			id: `settings.scope.${scope}`,
			title: `Settings for the ${scope === "app" ? "whole app" : scope}`,
			category: "Preferences",
			when: SCREEN,
			run: () => settings.selectScope(scope),
		}),
	),
	{
		id: "settings.onlySetHere",
		title: "Show only what the settings scope sets",
		category: "Preferences",
		when: SCREEN,
		run: () => {
			settings.onlySetHere = !settings.onlySetHere;
		},
	},
	{
		id: "settings.reset",
		title: "Reset the setting to the layer below",
		category: "Preferences",
		when: SCREEN,
		enabled: () => settings.selectedSetting !== undefined,
		run: () => settings.resetSelected(),
	},
	// The agent row that has the focus on the Agents page.
	...(
		[
			["agents.update", "Update the agent in a terminal", "update"],
			["agents.signIn", "Sign in to the agent in a terminal", "signIn"],
			["agents.check", "Check the agent again", "check"],
		] as const
	).map(
		([id, title, act]): Command => ({
			id,
			title,
			category: "Preferences",
			when: SCREEN,
			enabled: () => settings.agents.selected !== undefined,
			run: () => {
				const agent = settings.agents.selected;
				if (agent !== undefined) void settings.agents[act](agent);
			},
		}),
	),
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
