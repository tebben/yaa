import { errorMessage } from "@yaa/contracts/errors";
import type { EditorTarget, FileContent } from "@yaa/contracts/worktree-files";
import type { PanelContext } from "@yaa/plugin-api/ui";
import { targetKey } from "./tabs.ts";
import { createTextDoc, type TextDoc } from "./text-doc.svelte.ts";

export type DiffTarget = Extract<
	EditorTarget,
	{ kind: "diff" | "commit" | "branch" }
>;
export const isDiff = (
	target: EditorTarget | undefined,
): target is DiffTarget =>
	target?.kind === "diff" ||
	target?.kind === "commit" ||
	target?.kind === "branch";
// Whether the diff's new side is the worktree's file, which can be edited.
export const editsFile = (target: DiffTarget) =>
	target.kind === "branch" ||
	(target.kind === "diff" && target.section === "unstaged");
export type DiffTexts = {
	// The tab's key, and what it compares.
	key: string;
	target: DiffTarget;
	// The old side's path, which differs after a rename.
	originalPath: string;
	original: TextDoc;
	modified: TextDoc;
	readOnly: boolean;
};

const text = (content: FileContent) =>
	content.kind === "text"
		? content.text
		: content.kind === "missing"
			? ""
			: undefined;

// The two texts of the diff on screen. The new side of one that edits a file
// is the file's own text.
export const createDiffTexts = (
	panel: PanelContext,
	fail: (reason: unknown) => void,
) => {
	let current = $state.raw<DiffTexts>();
	let problem = $state<string>();
	let generation = 0;
	const replace = (texts: DiffTexts | undefined) => {
		current = texts;
	};
	// The two texts a diff compares; without `after` the new side is the
	// worktree's file.
	const sides = async (target: DiffTarget) => {
		if (target.kind === "commit") {
			const originalPath = target.originalPath ?? target.path;
			const [before, after] = await Promise.all([
				target.parent === null
					? Promise.resolve<FileContent>({ kind: "missing" })
					: panel.git.read({ commit: target.parent }, originalPath),
				panel.git.read({ commit: target.commit }, target.path),
			]);
			return { originalPath, before, after };
		}
		if (target.kind === "branch") {
			const originalPath = target.originalPath ?? target.path;
			const before = await panel.git.read(
				{ commit: target.base },
				originalPath,
			);
			return { originalPath, before, after: undefined };
		}
		const staged = target.section === "staged";
		const changes = await panel.git.changes();
		const change = changes.find((item) => item.path === target.path);
		const originalPath = staged
			? (change?.originalPath ?? target.path)
			: target.path;
		const [before, after] = await Promise.all([
			panel.git.read(staged ? "head" : "index", originalPath),
			staged
				? panel.git.read("index", target.path)
				: Promise.resolve(undefined),
		]);
		return { originalPath, before, after };
	};
	return {
		get texts() {
			return current;
		},
		get problem() {
			return problem;
		},
		async load(
			target: DiffTarget | undefined,
			modified: TextDoc | undefined,
			unreadable: "binary" | "tooLarge" | "missing" | undefined,
		) {
			const revision = ++generation;
			if (target === undefined) {
				problem = undefined;
				replace(undefined);
				return;
			}
			const unstaged = editsFile(target);
			// A pending load must not leave the previous tab's file attached.
			if (
				current !== undefined &&
				(current.key !== targetKey(target) ||
					(unstaged && current.modified !== modified))
			) {
				replace(undefined);
			}
			if (unstaged && (unreadable === "binary" || unreadable === "tooLarge")) {
				problem = "This diff is binary or too large to open.";
				replace(undefined);
				return;
			}
			// The file's own text is still loading, or being made for a deleted
			// file. A read-only stand-in would take what is typed and then drop
			// it, so the diff waits; this runs again once the text is there.
			if (unstaged && modified === undefined) {
				problem = undefined;
				replace(undefined);
				return;
			}
			// A commit's texts never change.
			if (target.kind === "commit" && current?.key === targetKey(target)) {
				return;
			}
			try {
				const { originalPath, before, after } = await sides(target);
				if (revision !== generation) return;
				const originalText = text(before);
				const modifiedText = after === undefined ? "" : text(after);
				if (originalText === undefined || modifiedText === undefined) {
					problem = "This diff is binary or too large to open.";
					replace(undefined);
					return;
				}
				const file = unstaged ? modified : undefined;
				problem = undefined;
				// The same comparison keeps its texts, which take the new ones:
				// others would take the diff back to its top.
				if (
					current?.key === targetKey(target) &&
					current.originalPath === originalPath &&
					(file === undefined ? current.readOnly : current.modified === file)
				) {
					current.original.set(originalText);
					if (file === undefined) current.modified.set(modifiedText);
					return;
				}
				replace({
					key: targetKey(target),
					target,
					originalPath,
					original: createTextDoc(originalPath, originalText),
					modified: file ?? createTextDoc(target.path, modifiedText),
					readOnly: file === undefined,
				});
			} catch (error) {
				if (revision !== generation) return;
				problem = errorMessage(error);
				replace(undefined);
				fail(error);
			}
		},
		dispose() {
			generation += 1;
			replace(undefined);
		},
	};
};
