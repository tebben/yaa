import { EditorView } from "@codemirror/view";
import { type ConflictSide, sideRanges } from "@yaa/contracts/conflicts";
import type { PanelContext } from "@yaa/plugin-api/ui";
import type { Attachment } from "svelte/attachments";
import { codeState } from "./code-editor.svelte.ts";
import { editorJumpText } from "./editor-jump-text.svelte.ts";
import type { EditorSettings } from "./editor-options.ts";
import { type Mark, marks, setMarks } from "./marks.svelte.ts";
import type { Merge } from "./merge.svelte.ts";
import { scrollMarks } from "./scroll-marks.svelte.ts";
import { createTextDoc } from "./text-doc.svelte.ts";

export type PaneSide = ConflictSide | "base";

type PaneOptions = {
	settings(): EditorSettings;
	jumpText: PanelContext["jumpText"];
};

// One read-only side above the merged text, with its conflicting lines
// coloured. It is made again when the side's text changes.
export const mergePane = (
	merge: Merge,
	side: PaneSide,
	{ settings, jumpText }: PaneOptions,
): Attachment<HTMLElement> => {
	return (element) => {
		const file = merge.file;
		const text = file?.texts[side];
		if (file === undefined || text === undefined) return;
		const doc = createTextDoc(file.path, text);
		const view = new EditorView({
			parent: element,
			state: codeState(
				doc,
				{ ...settings(), "keyboard.vim": false },
				{ readOnly: true, extra: [marks, scrollMarks] },
			),
		});
		const unread = jumpText(() => editorJumpText([view]))(element);
		// Follows the conflicts still open in the merged text.
		$effect(() => {
			if (side === "base") return;
			const className = `yaa-conflict-${side}`;
			setMarks(
				view,
				sideRanges(merge.lines(), merge.blocks, side, doc.lines()).flatMap(
					({ start, end }) =>
						Array.from(
							{ length: end - start + 1 },
							(_, index): Mark => ({ line: start + index, className }),
						),
				),
			);
		});
		// Follows the conflict the merged text is at.
		$effect(() => {
			if (side === "base") return;
			const shown = sideRanges(
				merge.lines(),
				merge.blocks.slice(0, merge.at + 1),
				side,
				doc.lines(),
			).at(-1);
			if (shown === undefined) return;
			view.dispatch({
				effects: EditorView.scrollIntoView(
					view.state.doc.line(Math.min(shown.start, view.state.doc.lines)).from,
					{ y: "center" },
				),
			});
		});
		return () => {
			if (typeof unread === "function") unread();
			view.destroy();
		};
	};
};
