import { EditorView } from "@codemirror/view";
import { errorMessage } from "@yaa/contracts/errors";
import type { FileContent } from "@yaa/contracts/worktree-files";
import type { OverlayContext } from "@yaa/plugin-api/ui";
import { untrack } from "svelte";
import type { Attachment } from "svelte/attachments";
import { codeState, settingsEffects } from "./code-editor.svelte.ts";
import { type EditorSettings, editorSettings } from "./editor-options.ts";
import { type Mark, marks, setMarks } from "./marks.svelte.ts";
import { scrollMarks } from "./scroll-marks.svelte.ts";
import { createTextDoc, type TextDoc } from "./text-doc.svelte.ts";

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
	marks: readonly Mark[];
	// The line to centre; the file's start when left out.
	reveal?: number;
};

// The file the preview has: its text, or why there is none.
type Loaded = { path: string; doc?: TextDoc; problem?: string };

// A preview always numbers its lines and wraps none, and takes no keys.
const look = (settings: EditorSettings): EditorSettings => ({
	...settings,
	"editor.lineNumbers": "on",
	"editor.wordWrap": "off",
	"editor.stickyScroll": false,
	"keyboard.vim": false,
});

const state = (doc: TextDoc | undefined, settings: EditorSettings) =>
	codeState(doc, look(settings), {
		readOnly: true,
		extra: [EditorView.editable.of(false), marks, scrollMarks],
	});

// A finder's read-only editor, showing what `shown` asks for. Its scroll
// commands are `<command>.scrollDown` and `<command>.scrollUp`. Call while
// the component sets up.
export const createFilePreview = (
	overlay: OverlayContext,
	{ command, shown }: { command: string; shown(): Previewed | undefined },
) => {
	let view = $state.raw<EditorView>();
	let loaded = $state.raw<Loaded>();
	let settings: EditorSettings | undefined;
	// The latest file asked for; the answers for earlier ones are stale.
	let latest = 0;
	const wanted = $derived(shown());
	const path = $derived(wanted?.path);

	overlay.settings.watch((values) => {
		settings = editorSettings.parse(values);
		view?.dispatch({ effects: settingsEffects(look(settings), view.state) });
	});

	const show = (next: Loaded | undefined) => {
		if (view !== undefined && settings !== undefined) {
			view.setState(state(next?.doc, settings));
		}
		loaded = next;
	};

	const load = (file: string) => {
		latest += 1;
		const asked = latest;
		const take = (content: FileContent) => {
			if (asked !== latest) return;
			show(
				content.kind === "text"
					? { path: file, doc: createTextDoc(file, content.text) }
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

	const centre = (on: EditorView, line: number) => {
		const { doc } = on.state;
		on.dispatch({
			effects: EditorView.scrollIntoView(
				doc.line(Math.min(Math.max(line, 1), doc.lines)).from,
				{ y: "center" },
			),
		});
	};

	$effect(() => {
		const next = wanted;
		const on = view;
		// Another file is still on its way.
		if (on === undefined || !next || loaded?.doc === undefined) return;
		if (loaded.path !== next.path) return;
		setMarks(on, next.marks);
		if (next.reveal !== undefined) centre(on, next.reveal);
	});

	// Half a page down or up.
	const scroll = (step: 1 | -1) => {
		if (view === undefined) return;
		const { scrollDOM } = view;
		scrollDOM.scrollTop += (step * scrollDOM.clientHeight) / 2;
	};
	overlay.commands.register(`${command}.scrollDown`, () => scroll(1));
	overlay.commands.register(`${command}.scrollUp`, () => scroll(-1));

	return {
		attach: ((element: HTMLElement) =>
			untrack(() => {
				if (settings === undefined) {
					throw new Error("The preview renders before its settings");
				}
				const created = new EditorView({
					parent: element,
					state: state(undefined, settings),
				});
				view = created;
				// If the preview opens hidden on a narrow window and is later widened,
				// centre the selected match once the editor gets height.
				let hadHeight = element.clientHeight > 0;
				const resized = new ResizeObserver(() => {
					const visible = element.clientHeight > 0;
					if (
						visible &&
						!hadHeight &&
						wanted?.reveal !== undefined &&
						loaded?.path === wanted.path
					) {
						centre(created, wanted.reveal);
					}
					hadHeight = visible;
				});
				resized.observe(element);
				return () => {
					resized.disconnect();
					latest += 1;
					view = undefined;
					loaded = undefined;
					created.destroy();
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
