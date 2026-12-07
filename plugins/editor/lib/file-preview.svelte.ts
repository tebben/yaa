import { errorMessage } from "@yaa/contracts/errors";
import type { FileContent } from "@yaa/contracts/worktree-files";
import type { OverlayContext } from "@yaa/plugin-api/ui";
import type { editor, IRange } from "monaco-editor/editor";
import { untrack } from "svelte";
import type { Attachment } from "svelte/attachments";
import { type EditorSettings, editorSettings } from "./editor-options.ts";
import {
	applyTheme,
	createEditor,
	createModel,
	remeasureFonts,
	settingsOptions,
} from "./monaco.svelte.ts";

const unreadable = {
	binary: "This file is not UTF-8 text.",
	tooLarge: "This file is too large to open.",
	missing: "This file no longer exists.",
} as const;

// What a finder wants its preview to show.
export type Previewed = {
	path: string;
	// The file is read anew when this changes.
	version: unknown;
	marks: readonly editor.IModelDeltaDecoration[];
	// The place to centre; the file's start when left out.
	reveal?: IRange;
};

// The file the preview has: its text, or why there is none.
type Loaded = { path: string; model?: editor.ITextModel; problem?: string };

const options = (settings: EditorSettings) => ({
	...settingsOptions(settings),
	lineNumbers: "on" as const,
	minimap: { enabled: false },
	wordWrap: "off" as const,
	readOnly: true,
	domReadOnly: true,
	contextmenu: false,
});

// A finder's read-only editor, showing what `shown` asks for. Its scroll
// commands are `<command>.scrollDown` and `<command>.scrollUp`. Call while
// the component sets up.
export const createFilePreview = (
	overlay: OverlayContext,
	{ command, shown }: { command: string; shown(): Previewed | undefined },
) => {
	const worktree = overlay.worktree.id;
	let view = $state.raw<editor.IStandaloneCodeEditor>();
	let marks: editor.IEditorDecorationsCollection | undefined;
	let loaded = $state.raw<Loaded>();
	let settings: EditorSettings | undefined;
	// The latest file asked for; the answers for earlier ones are stale.
	let latest = 0;
	const wanted = $derived(shown());
	const path = $derived(wanted?.path);

	overlay.settings.watch((values) => {
		settings = editorSettings.parse(values);
		if (view === undefined) return;
		applyTheme();
		view.updateOptions(options(settings));
		remeasureFonts();
	});

	const show = (next: Loaded | undefined) => {
		const previous = loaded?.model;
		view?.setModel(next?.model ?? null);
		loaded = next;
		previous?.dispose();
	};

	const load = (file: string) => {
		latest += 1;
		const asked = latest;
		const take = (content: FileContent) => {
			if (asked !== latest) return;
			show(
				content.kind === "text"
					? {
							path: file,
							model: createModel(worktree, file, content.text),
						}
					: { path: file, problem: unreadable[content.kind] },
			);
		};
		overlay.files.read(file).then(take, (reason) => {
			if (asked === latest) {
				show({ path: file, problem: errorMessage(reason) });
			}
		});
	};

	const version = $derived(wanted?.version);
	// Reads the file anew for each file asked for and each new version.
	$effect(() => {
		const file = path;
		void version;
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
		const next = wanted;
		const model = loaded?.model;
		if (view === undefined || marks === undefined) return;
		// Another file is still on its way.
		if (!next || !model || loaded?.path !== next.path) {
			marks.clear();
			return;
		}
		marks.set([...next.marks]);
		if (next.reveal) view.revealRangeInCenter(next.reveal);
	});

	// Half a page down or up.
	const scroll = (step: 1 | -1) => {
		if (view === undefined) return;
		const half = view.getLayoutInfo().height / 2;
		view.setScrollTop(view.getScrollTop() + step * half);
	};
	overlay.commands.register(`${command}.scrollDown`, () => scroll(1));
	overlay.commands.register(`${command}.scrollUp`, () => scroll(-1));

	return {
		attach: ((element: HTMLElement) =>
			untrack(() => {
				if (settings === undefined) {
					throw new Error("The preview renders before its settings");
				}
				const created = createEditor(element, options(settings));
				marks = created.createDecorationsCollection();
				view = created;
				// If the preview opens hidden on a narrow window and is later widened,
				// centre the selected match once the editor gets height.
				let hadHeight = created.getLayoutInfo().height > 0;
				const layout = created.onDidLayoutChange((info) => {
					const visible = info.height > 0;
					if (
						visible &&
						!hadHeight &&
						wanted?.reveal &&
						loaded?.path === wanted.path
					) {
						created.revealRangeInCenter(wanted.reveal);
					}
					hadHeight = visible;
				});
				return () => {
					layout.dispose();
					latest += 1;
					show(undefined);
					view = undefined;
					marks = undefined;
					created.dispose();
				};
			})) satisfies Attachment<HTMLElement>,
		// Nothing is asked for.
		get empty() {
			return wanted === undefined;
		},
		get path() {
			return path;
		},
		// Why the file asked for is not on show.
		get problem() {
			return loaded !== undefined && loaded.path === path
				? loaded.problem
				: undefined;
		},
	};
};

export type FilePreview = ReturnType<typeof createFilePreview>;
