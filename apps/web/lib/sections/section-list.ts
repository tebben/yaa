// Pure ordering and navigation helpers for top-level app sections
// (docs/spec/01-ui-layout-theming.md).
export type SectionPlacement = "top" | "bottom";

export type ListedSection = {
	id: string;
	title: string;
	placement: SectionPlacement;
	hasMenu: boolean;
	kind: "builtin" | "plugin";
};

// Orders the left rail: built-in top sections (Projects), plugin top sections,
// then plugin bottom sections, then built-in bottom sections (Settings).
export const orderedSections = <T extends ListedSection>(
	builtinsTop: readonly T[],
	pluginSections: readonly T[],
	builtinsBottom: readonly T[],
): { top: T[]; bottom: T[]; all: T[] } => {
	const top = [
		...builtinsTop,
		...pluginSections.filter(({ placement }) => placement === "top"),
	];
	const bottom = [
		...pluginSections.filter(({ placement }) => placement === "bottom"),
		...builtinsBottom,
	];
	return { top, bottom, all: [...top, ...bottom] };
};

// The next or previous section id, wrapping around the rail.
export const adjacentSection = (
	all: readonly { id: string }[],
	activeId: string,
	delta: 1 | -1,
): string | undefined => {
	if (all.length === 0) return undefined;
	const index = all.findIndex(({ id }) => id === activeId);
	if (index < 0) return all[0]?.id;
	return all[(index + delta + all.length) % all.length]?.id;
};

// Where "Previous section" lands: the section shown before if it is still
// present and not the active one, else the default section.
export const fallbackSection = (
	all: readonly { id: string }[],
	activeId: string,
	previousId: string | undefined,
	defaultId = "projects",
): string => {
	if (
		previousId !== undefined &&
		previousId !== activeId &&
		all.some(({ id }) => id === previousId)
	) {
		return previousId;
	}
	if (all.some(({ id }) => id === defaultId)) return defaultId;
	return all[0]?.id ?? defaultId;
};

// Keeps the active section if still present, otherwise returns to the default.
export const resolveActiveSection = (
	all: readonly { id: string }[],
	activeId: string,
	defaultId = "projects",
): string => {
	if (all.some(({ id }) => id === activeId)) return activeId;
	return all.find(({ id }) => id === defaultId)?.id ?? all[0]?.id ?? defaultId;
};
