import type { FileContent } from "@yaa/contracts/worktree-files";
import type { OverlayContext } from "@yaa/plugin-api/ui";
import type { editor } from "monaco-editor/editor";
import { untrack } from "svelte";
import type { Attachment } from "svelte/attachments";
import { editorProtocol } from "../protocol.ts";
import { type EditorSettings, editorSettings } from "./editor-options.ts";
import {
	applyTheme,
	createEditor,
	createModel,
	remeasureFonts,
	settingsOptions,
} from "./monaco.svelte.ts";
import type { SearchController } from "./search.svelte.ts";

const unreadable = {
	binary: "This file is not UTF-8 text.",
	tooLarge: "This file is too large to open.",
	missing: "This file no longer exists.",
} as const;

const describe = (reason: unknown) =>
	reason instanceof Error ? reason.message : String(reason);

// The file the preview shows: its text, or why there is none.
type Shown = { path: string; model?: editor.ITextModel; problem?: string };

const options = (element: Element, settings: EditorSettings) => ({
	...settingsOptions(element, settings),
	lineNumbers: "on" as const,
	minimap: { enabled: false },
	wordWrap: "off" as const,
	readOnly: true,
	domReadOnly: true,
	contextmenu: false,
});

// The popup's read-only editor: the selected match's file, with every match
// of it marked and the selected line centred. Call while the component sets
// up.
export const createSearchPreview = (
	overlay: OverlayContext,
	search: SearchController,
) => {
	const server = overlay.backend(editorProtocol);
	const worktree = overlay.worktree.id;
	let view = $state.raw<editor.IStandaloneCodeEditor>();
	let marks: editor.IEditorDecorationsCollection | undefined;
	let shown = $state.raw<Shown>();
	let settings: EditorSettings | undefined;
	// The latest file asked for; the answers for earlier ones are stale.
	let latest = 0;

	overlay.settings.watch((values) => {
		settings = editorSettings.parse(values);
		const element = view?.getContainerDomNode();
		if (view === undefined || element === undefined) return;
		applyTheme(element);
		view.updateOptions(options(element, settings));
		remeasureFonts();
	});

	const show = (next: Shown | undefined) => {
		const previous = shown?.model;
		view?.setModel(next?.model ?? null);
		shown = next;
		previous?.dispose();
	};

	const load = (path: string) => {
		latest += 1;
		const asked = latest;
		const take = (content: FileContent) => {
			if (asked !== latest) return;
			show(
				content.kind === "text"
					? { path, model: createModel(worktree, path, content.text) }
					: { path, problem: unreadable[content.kind] },
			);
		};
		server.request("read", { worktree, path }).then(take, (reason) => {
			if (asked === latest) show({ path, problem: describe(reason) });
		});
	};

	const path = $derived(search.match?.path);
	// Reads the file anew for each file selected and each new result.
	$effect(() => {
		const file = path;
		void search.matches;
		if (view === undefined) return;
		untrack(() => {
			if (file !== undefined) load(file);
			else {
				latest += 1;
				show(undefined);
			}
		});
	});

	$effect(() => {
		const match = search.match;
		const model = shown?.model;
		if (view === undefined || marks === undefined) return;
		// The file of another match is still on its way.
		if (!match || !model || shown?.path !== match.path) {
			marks.clear();
			return;
		}
		marks.set(
			search.matches
				.filter((found) => found.path === match.path)
				.flatMap(({ line, ranges }) => {
					const current = line === match.line;
					const marked: editor.IModelDeltaDecoration[] = ranges.map(
						({ start, end }) => ({
							range: {
								startLineNumber: line,
								startColumn: start + 1,
								endLineNumber: line,
								endColumn: end + 1,
							},
							options: {
								inlineClassName: current
									? "search-match selected"
									: "search-match",
							},
						}),
					);
					if (current) {
						marked.push({
							range: {
								startLineNumber: line,
								startColumn: 1,
								endLineNumber: line,
								endColumn: 1,
							},
							options: { isWholeLine: true, className: "search-line" },
						});
					}
					return marked;
				}),
		);
		view.revealRangeInCenter({
			startLineNumber: match.line,
			startColumn: match.column,
			endLineNumber: match.line,
			endColumn: match.column + match.length,
		});
	});

	// Half a page down or up.
	const scroll = (step: 1 | -1) => {
		if (view === undefined) return;
		const half = view.getLayoutInfo().height / 2;
		view.setScrollTop(view.getScrollTop() + step * half);
	};
	overlay.commands.register("editor.search.scrollDown", () => scroll(1));
	overlay.commands.register("editor.search.scrollUp", () => scroll(-1));

	return {
		attach: ((element: HTMLElement) =>
			untrack(() => {
				if (settings === undefined) {
					throw new Error("The preview renders before its settings");
				}
				const created = createEditor(element, options(element, settings));
				marks = created.createDecorationsCollection();
				view = created;
				return () => {
					latest += 1;
					show(undefined);
					view = undefined;
					marks = undefined;
					created.dispose();
				};
			})) satisfies Attachment<HTMLElement>,
		get title() {
			const file = search.match?.path;
			return file?.slice(file.lastIndexOf("/") + 1) ?? "Preview";
		},
		// Why the selected match's file is not on show.
		get problem() {
			return shown !== undefined && shown.path === search.match?.path
				? shown.problem
				: undefined;
		},
	};
};
