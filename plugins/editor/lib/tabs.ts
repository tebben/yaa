import { type EditorTarget, imageMime } from "@yaa/contracts/worktree-files";
import type { TabsState } from "./stored.ts";

const CLOSED_LIMIT = 20;
export const NO_TABS: TabsState = { open: [], active: null, closed: [] };

export const targetKey = (target: EditorTarget): string => {
	switch (target.kind) {
		case "file":
		case "merge":
			return JSON.stringify([target.kind, target.path]);
		case "diff":
			return JSON.stringify([target.kind, target.section, target.path]);
		case "commit":
			return JSON.stringify([target.kind, target.commit, target.path]);
		case "branch":
			return JSON.stringify([target.kind, target.base, target.path]);
		case "report":
			return JSON.stringify([target.kind]);
		case "artifact":
			return JSON.stringify([target.kind, target.chat, target.id]);
	}
};

// The targets that show no file of the worktree.
type Virtual = Extract<EditorTarget, { kind: "report" | "artifact" }>;

export const isVirtual = (target: EditorTarget): target is Virtual =>
	target.kind === "report" || target.kind === "artifact";

export const targetPath = (target: EditorTarget): string | undefined =>
	isVirtual(target) ? undefined : target.path;

// Whether the target shows the worktree's file, which the editor holds and
// may save; a commit's diff shows git's copies, and the review report and an
// artifact are no file of the worktree.
export const usesFile = (
	target: EditorTarget,
): target is Exclude<EditorTarget, { kind: "commit" } | Virtual> =>
	target.kind !== "commit" && !isVirtual(target);

// The name of a tab that shows no file.
export const virtualName = (target: Virtual): string =>
	target.kind === "report" ? "Review report" : target.title;

// What a file can show besides its text: `markdown` its read view, `svg` the
// image it draws, and `image` is one with no text to show.
export type PreviewKind = "markdown" | "svg" | "image";

export const previewKind = (path: string): PreviewKind | undefined => {
	if (/\.md$/i.test(path)) return "markdown";
	const mime = imageMime(path);
	if (mime === undefined) return undefined;
	return mime === "image/svg+xml" ? "svg" : "image";
};

// Whether saving applies: a staged diff, a commit's diff, the review report
// and an artifact are read-only, and an image shown as one has no text.
export const writable = (
	target: EditorTarget,
): target is Exclude<EditorTarget, { kind: "commit" } | Virtual> =>
	(target.kind === "file" && previewKind(target.path) !== "image") ||
	target.kind === "merge" ||
	target.kind === "branch" ||
	(target.kind === "diff" && target.section === "unstaged");

// What a tab says after its name about what it shows.
export const tabDetail = (target: EditorTarget): string | undefined => {
	switch (target.kind) {
		case "file":
		case "report":
			return undefined;
		case "diff":
			return target.section;
		case "merge":
			return "merge";
		case "commit":
			return target.commit.slice(0, 7);
		case "branch":
			return `since ${target.base.slice(0, 7)}`;
		case "artifact":
			return target.version > 1 ? `v${target.version}` : undefined;
	}
};

const has = (tabs: TabsState, id: string) =>
	tabs.open.some((tab) => targetKey(tab.target) === id);

export const keepTab = (tabs: TabsState, id: string): TabsState => ({
	...tabs,
	open: tabs.open.map((tab) =>
		targetKey(tab.target) === id ? { ...tab, preview: false } : tab,
	),
});

export const keepAllTabs = (tabs: TabsState): TabsState =>
	tabs.open.some((tab) => tab.preview)
		? { ...tabs, open: tabs.open.map((tab) => ({ ...tab, preview: false })) }
		: tabs;

export const activateTab = (tabs: TabsState, id: string): TabsState =>
	has(tabs, id) ? { ...tabs, active: id } : tabs;

export const openTab = (
	tabs: TabsState,
	target: EditorTarget,
	keep: boolean,
): TabsState => {
	const id = targetKey(target);
	if (has(tabs, id)) {
		// The tab takes what it is opened with, such as an artifact's newer
		// version.
		const shown = activateTab(
			{
				...tabs,
				open: tabs.open.map((tab) =>
					targetKey(tab.target) === id ? { ...tab, target } : tab,
				),
			},
			id,
		);
		return keep ? keepTab(shown, id) : shown;
	}
	const tab = { target, preview: !keep };
	const preview = keep ? -1 : tabs.open.findIndex((other) => other.preview);
	const open =
		preview < 0
			? tabs.open.toSpliced(
					tabs.open.findIndex(
						(other) => targetKey(other.target) === tabs.active,
					) + 1,
					0,
					tab,
				)
			: tabs.open.toSpliced(preview, 1, tab);
	return { ...tabs, open, active: id };
};

export const closeTab = (tabs: TabsState, id: string): TabsState => {
	const index = tabs.open.findIndex((tab) => targetKey(tab.target) === id);
	const closing = tabs.open[index];
	if (closing === undefined) return tabs;
	const open = tabs.open.toSpliced(index, 1);
	const next = open[index] ?? open.at(-1);
	return {
		open,
		active:
			tabs.active === id
				? next === undefined
					? null
					: targetKey(next.target)
				: tabs.active,
		closed: [
			...tabs.closed.filter((other) => targetKey(other) !== id),
			closing.target,
		].slice(-CLOSED_LIMIT),
	};
};

// Closes every tab but `id` that `closes` allows, such as those without
// unsaved text, and shows `id`.
export const closeOtherTabs = (
	tabs: TabsState,
	id: string,
	closes: (target: EditorTarget) => boolean,
): TabsState =>
	activateTab(
		tabs.open.reduce(
			(left, tab) =>
				targetKey(tab.target) !== id && closes(tab.target)
					? closeTab(left, targetKey(tab.target))
					: left,
			tabs,
		),
		id,
	);

export const reopenTab = (tabs: TabsState): TabsState => {
	const closed = tabs.closed.filter((target) => !has(tabs, targetKey(target)));
	const target = closed.pop();
	return target === undefined
		? { ...tabs, closed }
		: openTab({ ...tabs, closed }, target, true);
};

export const cycleTab = (tabs: TabsState, step: 1 | -1): TabsState => {
	const index = tabs.open.findIndex(
		(tab) => targetKey(tab.target) === tabs.active,
	);
	const next = tabs.open.at((index + step) % tabs.open.length);
	return next === undefined
		? tabs
		: { ...tabs, active: targetKey(next.target) };
};

export const tabLabels = (
	paths: readonly string[],
): { path: string; name: string; folder: string | undefined }[] => {
	const split = paths.map((path) => {
		const slash = path.lastIndexOf("/");
		return {
			path,
			name: path.slice(slash + 1),
			folder: path.slice(0, Math.max(slash, 0)),
		};
	});
	return split.map(({ path, name, folder }) => ({
		path,
		name,
		folder:
			folder !== "" && split.filter((other) => other.name === name).length > 1
				? folder
				: undefined,
	}));
};
