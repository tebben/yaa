import type { PanelContext } from "@yaa/plugin-api/ui";
import {
	createWorktreeImages,
	svgUrl,
	type WorktreeImage,
} from "@yaa/ui/images";
import type { editor } from "monaco-editor/editor";
import { tick, untrack } from "svelte";
import type { Attachment } from "svelte/attachments";
import { SvelteSet } from "svelte/reactivity";
import { liveText } from "./model-text.svelte.ts";
import { previewKind } from "./tabs.ts";

type ReadViewOptions = {
	panel: PanelContext;
	// The file tab on screen; undefined on any other kind of tab.
	path(): string | undefined;
	// True while the virtual review report tab is on screen.
	report(): boolean;
	model(): editor.ITextModel | undefined;
	focusEditor(): void;
	fail(reason: unknown): void;
};

const REPORT_KEY = "\0report";

// What the editor shows of a file in place of its text: Markdown to read, or
// the image the file is or draws. Markdown opens as text and an SVG as its
// image, and each open tab can switch. Call while the component sets up.
export const createReadView = ({
	panel,
	path,
	report,
	model,
	focusEditor,
	fail,
}: ReadViewOptions) => {
	// The files switched from what they open as.
	const switched = new SvelteSet<string>();
	const outlines = new SvelteSet<string>();
	const images = createWorktreeImages(panel.files, fail);
	let element: HTMLElement | undefined;
	// The file whose view takes focus once it is on the page.
	let focusing: string | undefined;

	const shows = (file: string) => {
		const kind = previewKind(file);
		if (kind === "markdown") return switched.has(file);
		if (kind === "svg") return !switched.has(file);
		return kind === "image";
	};
	const flip = (file: string) => {
		if (!switched.delete(file)) switched.add(file);
	};
	const activeKey = () => (report() ? REPORT_KEY : path());
	const arrive = () => {
		if (element === undefined || focusing === undefined) return;
		if (focusing !== activeKey()) return;
		focusing = undefined;
		const target =
			element.querySelector<HTMLElement>("[data-focus-entry]") ?? element;
		target.focus(
			target.hasAttribute("data-nav-scroll")
				? { preventScroll: true }
				: undefined,
		);
	};
	const focus = (file: string) => {
		focusing = file;
		void tick().then(arrive);
	};

	// What is on screen in place of text.
	const current = $derived.by(() => {
		if (report()) return "markdown";
		const file = path();
		if (file === undefined || !shows(file)) return undefined;
		if (previewKind(file) === "image") return "image";
		if (model() === undefined) return undefined;
		return previewKind(file) === "markdown" ? "markdown" : "image";
	});
	// What the file can switch between: its text and this.
	const toggleable = $derived.by(() => {
		const file = path();
		if (file === undefined || model() === undefined) return undefined;
		const kind = previewKind(file);
		return kind === "image" ? undefined : kind;
	});
	// An SVG's image is drawn from its text, unsaved edits and all.
	const drawing = $derived.by(() => {
		const file = path();
		const text = model();
		return file !== undefined &&
			previewKind(file) === "svg" &&
			text !== undefined
			? liveText(text)
			: undefined;
	});
	// An image with no text is read from the disk.
	const unread = $derived.by(() => {
		const file = path();
		return file !== undefined && previewKind(file) === "image"
			? file
			: undefined;
	});
	$effect(() => (unread === undefined ? undefined : images.show(unread)));

	const toggle = () => {
		const file = path();
		if (file === undefined || toggleable === undefined) return;
		flip(file);
		if (shows(file)) focus(file);
		else void tick().then(focusEditor);
	};
	const toggleToc = () => {
		const key = activeKey();
		if (key === undefined || current !== "markdown") return;
		if (!outlines.delete(key)) outlines.add(key);
	};
	$effect(() => {
		const mode =
			toggleable === undefined
				? undefined
				: panel.commands.register("editor.togglePreview", toggle);
		const toc =
			current === "markdown"
				? panel.commands.register("editor.toggleMarkdownToc", toggleToc)
				: undefined;
		return () => {
			mode?.dispose();
			toc?.dispose();
		};
	});

	return {
		get current() {
			return current;
		},
		get toggleable() {
			return toggleable;
		},
		// Whether the table of contents shows.
		get toc() {
			const key = activeKey();
			return key !== undefined && outlines.has(key);
		},
		focusReport() {
			focus(REPORT_KEY);
		},
		// The image on screen; undefined while it is read.
		get image(): WorktreeImage | undefined {
			const file = path();
			if (file === undefined || current !== "image") return undefined;
			return drawing ? { url: svgUrl(drawing()) } : images.get(file);
		},
		// Whether the file is to show something other than its text.
		shows,
		toggle,
		toggleToc,
		focus,
		// Switches a file that has text to it, as going to a line does. Says
		// whether it did.
		showText(file: string) {
			if (previewKind(file) === "image" || !shows(file)) return false;
			flip(file);
			return true;
		},
		// The element that shows in place of the text, which takes focus.
		attach: ((node: HTMLElement) =>
			untrack(() => {
				element = node;
				arrive();
				return () => {
					element = undefined;
				};
			})) satisfies Attachment<HTMLElement>,
		forget(file: string) {
			switched.delete(file);
			outlines.delete(file);
		},
	};
};

export type ReadView = ReturnType<typeof createReadView>;
