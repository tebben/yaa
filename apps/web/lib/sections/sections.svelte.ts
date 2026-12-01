import FolderGit2 from "@lucide/svelte/icons/folder-git-2";
import Settings from "@lucide/svelte/icons/settings";
import type { IconSource } from "@yaa/ui";
import type { Crumb } from "../shell/index.ts";
import {
	fallbackSection,
	type ListedSection,
	orderedSections,
	resolveActiveSection,
} from "./section-list.ts";

export type SectionItem = ListedSection & { icon: IconSource };

const PROJECTS_SECTION: SectionItem = {
	id: "projects",
	title: "Projects",
	icon: FolderGit2,
	placement: "top",
	hasMenu: true,
	kind: "builtin",
};

const SETTINGS_SECTION: SectionItem = {
	id: "settings",
	title: "Settings",
	icon: Settings,
	placement: "bottom",
	hasMenu: true,
	kind: "builtin",
};

const BUILTIN_TOP: readonly SectionItem[] = [PROJECTS_SECTION];
const BUILTIN_BOTTOM: readonly SectionItem[] = [SETTINGS_SECTION];

// Top-level app sections in the persistent left rail: built-in Projects and
// Settings plus any sections contributed by loaded plugins
// (docs/spec/01-ui-layout-theming.md).
export const createSections = () => {
	let pluginSections = $state.raw<readonly SectionItem[]>([]);
	let activeId = $state("projects");
	let previousId = $state<string>();
	let pluginCrumbs = $state.raw<{ id: string; crumbs: readonly Crumb[] }>();

	const ordered = $derived(
		orderedSections(BUILTIN_TOP, pluginSections, BUILTIN_BOTTOM),
	);
	const active = $derived(
		ordered.all.find(({ id }) => id === activeId) ?? PROJECTS_SECTION,
	);

	const show = (id: string) => {
		if (id === activeId || !ordered.all.some((item) => item.id === id)) return;
		previousId = activeId;
		activeId = id;
		pluginCrumbs = undefined;
	};

	return {
		get top(): readonly SectionItem[] {
			return ordered.top;
		},
		get bottom(): readonly SectionItem[] {
			return ordered.bottom;
		},
		get all(): readonly SectionItem[] {
			return ordered.all;
		},
		get active(): SectionItem {
			return active;
		},
		get activeId(): string {
			return active.id;
		},
		get previousId(): string | undefined {
			return previousId;
		},
		show,
		back() {
			show(fallbackSection(ordered.all, active.id, previousId));
		},
		setPluginSections(next: readonly SectionItem[]) {
			pluginSections = next;
			const nextActive = resolveActiveSection(
				orderedSections(BUILTIN_TOP, next, BUILTIN_BOTTOM).all,
				activeId,
			);
			if (nextActive !== activeId) {
				activeId = nextActive;
				pluginCrumbs = undefined;
			}
			if (
				previousId !== undefined &&
				!orderedSections(BUILTIN_TOP, next, BUILTIN_BOTTOM).all.some(
					({ id }) => id === previousId,
				)
			) {
				previousId = undefined;
			}
		},
		setPluginCrumbs(id: string, crumbs: readonly Crumb[]) {
			if (activeId === id) pluginCrumbs = { id, crumbs };
		},
		crumbsFor(section: SectionItem): readonly Crumb[] {
			if (pluginCrumbs?.id === section.id) return pluginCrumbs.crumbs;
			return [{ icon: section.icon, label: section.title }];
		},
	};
};

export type SectionsController = ReturnType<typeof createSections>;
