import ArrowLeftRight from "@lucide/svelte/icons/arrow-left-right";
import Compass from "@lucide/svelte/icons/compass";
import FolderGit2 from "@lucide/svelte/icons/folder-git-2";
import Settings from "@lucide/svelte/icons/settings";
import { fuzzyMatch } from "@yaa/commands/fuzzy-match";
import type { Command } from "../commands/index.ts";
import type { PaletteItem, PaletteSource } from "../palette/index.ts";
import { adjacentSection, fallbackSection } from "./section-list.ts";
import type { SectionItem, SectionsController } from "./sections.svelte.ts";

// How many rail positions have numbered shortcuts under `leader tab`.
export const NUMBERED_SECTIONS = 9;

type SectionCommandsOptions = {
	sections: SectionsController;
	show(id: string): void;
	pick(source: PaletteSource): void;
};

const sectionPicker = (
	sections: SectionsController,
	show: (id: string) => void,
): PaletteSource => ({
	label: "Go to section",
	placeholder: "Go to a section",
	items: (query) =>
		fuzzyMatch(query, sections.all, ({ title }) => title).map(
			(section, index): PaletteItem => ({
				id: section.id,
				label: section.title,
				detail: section.id === sections.activeId ? "current" : `${index + 1}`,
			}),
		),
	empty: () => "No matching sections",
	accept: ({ id }) => show(id),
});

// App-wide section switching commands for the rail, palette and leader menu.
export const sectionCommands = ({
	sections,
	show,
	pick,
}: SectionCommandsOptions): Command[] => {
	const step = (delta: 1 | -1) => {
		const next = adjacentSection(sections.all, sections.activeId, delta);
		if (next !== undefined) show(next);
	};
	return [
		...Array.from({ length: NUMBERED_SECTIONS }, (_, position): Command => {
			const number = position + 1;
			return {
				id: `section.show.${number}`,
				title: `Show section ${number}`,
				category: "Section",
				enabled: () => sections.all[position] !== undefined,
				label: () => sections.all[position]?.title,
				iconOf: () => sections.all[position]?.icon,
				run: () => {
					const target = sections.all[position];
					if (target !== undefined) show(target.id);
				},
			};
		}),
		{
			id: "section.back",
			title: "Previous section",
			category: "Section",
			icon: ArrowLeftRight,
			enabled: () => sections.all.length > 1,
			run: () =>
				show(
					fallbackSection(sections.all, sections.activeId, sections.previousId),
				),
		},
		{
			id: "section.goTo",
			title: "Go to section",
			category: "Section",
			icon: Compass,
			run: () => pick(sectionPicker(sections, show)),
		},
		{
			id: "section.previous",
			title: "Previous section in rail",
			category: "Section",
			enabled: () => sections.all.length > 1,
			run: () => step(-1),
		},
		{
			id: "section.next",
			title: "Next section in rail",
			category: "Section",
			enabled: () => sections.all.length > 1,
			run: () => step(1),
		},
		{
			id: "section.show.projects",
			title: "Go to Projects",
			category: "Section",
			icon: FolderGit2,
			run: () => show("projects"),
		},
		{
			id: "section.show.settings",
			title: "Go to Settings",
			category: "Section",
			icon: Settings,
			run: () => show("settings"),
		},
	];
};

// One Go-to command per plugin-contributed section, registered with the
// plugin's own contribution lifecycle so hot reload replaces them cleanly.
export const pluginSectionCommands = (
	list: readonly SectionItem[],
	show: (id: string) => void,
): Command[] =>
	list.map(({ id, title, icon }) => ({
		id: `section.show.${id}`,
		title: `Go to ${title}`,
		category: "Section",
		icon,
		run: () => show(id),
	}));
