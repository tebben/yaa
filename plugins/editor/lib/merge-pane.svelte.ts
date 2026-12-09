import { type ConflictSide, sideRanges } from "@yaa/contracts/conflicts";
import type { PanelContext } from "@yaa/plugin-api/ui";
import { Range } from "monaco-editor/editor";
import type { Attachment } from "svelte/attachments";
import { editorJumpText } from "./editor-jump-text.svelte.ts";
import type { EditorSettings } from "./editor-options.ts";
import type { Merge } from "./merge.svelte.ts";
import { createEditor, createModel, settingsOptions } from "./monaco.svelte.ts";

export type PaneSide = ConflictSide | "base";

type PaneOptions = {
	worktree: string;
	settings(): EditorSettings;
	jumpText: PanelContext["jumpText"];
};

// One read-only side above the merged text, with its conflicting lines
// coloured. It is made again when the side's text changes.
export const mergePane = (
	merge: Merge,
	side: PaneSide,
	{ worktree, settings, jumpText }: PaneOptions,
): Attachment<HTMLElement> => {
	return (element) => {
		const file = merge.file;
		const text = file?.texts[side];
		if (file === undefined || text === undefined) return;
		const model = createModel(worktree, file.path, text);
		const view = createEditor(element, {
			...settingsOptions(settings()),
			readOnly: true,
			minimap: { enabled: false },
		});
		view.setModel(model);
		const unread = jumpText(() => editorJumpText([view]))(element);
		const marks = view.createDecorationsCollection();
		// Follows the conflicts still open in the merged text.
		$effect(() => {
			if (side === "base") return;
			const ranges = sideRanges(
				merge.lines(),
				merge.blocks,
				side,
				model.getLinesContent(),
			);
			marks.set(
				ranges.map(({ start, end }) => ({
					range: new Range(start, 1, end, 1),
					options: { isWholeLine: true, className: `yaa-conflict-${side}` },
				})),
			);
		});
		// Follows the conflict the merged text is at.
		$effect(() => {
			if (side === "base") return;
			const shown = sideRanges(
				merge.lines(),
				merge.blocks.slice(0, merge.at + 1),
				side,
				model.getLinesContent(),
			).at(-1);
			if (shown !== undefined) view.revealLineInCenter(shown.start);
		});
		return () => {
			if (typeof unread === "function") unread();
			view.dispose();
			model.dispose();
		};
	};
};
