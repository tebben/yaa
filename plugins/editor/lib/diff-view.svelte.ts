import {
	MergeView,
	originalDocChangeEffect,
	unifiedMergeView,
} from "@codemirror/merge";
import { EditorState, type Extension } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import type { PanelContext } from "@yaa/plugin-api/ui";
import { untrack } from "svelte";
import type { Attachment } from "svelte/attachments";
import {
	codeExtensions,
	follow,
	goTo,
	host,
	settingsEffects,
	takesText,
	useVimSettings,
} from "./code-editor.svelte.ts";
import { alignSides, sideGaps } from "./diff-align.svelte.ts";
import type { DiffTexts } from "./diff-texts.svelte.ts";
import { editorJumpText } from "./editor-jump-text.svelte.ts";
import type { EditorSettings } from "./editor-options.ts";
import type { GoTo } from "./file-view.svelte.ts";
import { diffChanges, drawTicks, tickOf } from "./scroll-marks.svelte.ts";
import type { VimHost } from "./vim.svelte.ts";

// The diff on screen: the tab it is for, and its two texts.
type Shown = Pick<DiffTexts, "key" | "original" | "modified" | "readOnly">;

// The editors a diff is drawn with: one for each side, or one for both when
// there is no room for two.
type Drawn = {
	shown: Shown;
	unified: boolean;
	original: EditorView | undefined;
	modified: EditorView;
	// Follows changed settings.
	configure(settings: EditorSettings): void;
	destroy(): void;
};

// Under this width a diff shows its two sides as one text.
const UNIFIED_BELOW_PX = 720;

// Names for the sides' editors, whichever way the diff is drawn.
const oldSide = EditorView.editorAttributes.of({ class: "yaa-diff-old" });
const newSide = EditorView.editorAttributes.of({ class: "yaa-diff-new" });

// The two sides scroll as one, so neither keeps lines at its own top or has
// room under its last line, and they share one strip of scroll marks.
const sideSettings = (settings: EditorSettings): EditorSettings => ({
	...settings,
	"editor.stickyScroll": false,
	"editor.scrollBeyondLastLine": false,
	"editor.scrollMarks": false,
});

// The panel's diff: two texts side by side, the old one read-only, or as one
// text when the panel is narrow. `extra` is what each side's editor has
// beside what every editor has.
export const createDiffView = (
	vimHost: VimHost,
	{ captureKeys, jumpText }: Pick<PanelContext, "captureKeys" | "jumpText">,
	extra: { original(): Extension; modified(): Extension },
) => {
	let element: HTMLElement | undefined;
	let drawn = $state.raw<Drawn>();
	let settings: EditorSettings | undefined;
	let wanted: Shown | undefined;
	let narrow = false;
	// Where to go in a diff once it shows.
	let going: (GoTo & { key: string }) | undefined;

	const views = () =>
		drawn === undefined
			? []
			: [drawn.original, drawn.modified].filter((view) => view !== undefined);

	const arrive = () => {
		if (going === undefined || drawn === undefined) return;
		if (going.key !== drawn.shown.key) return;
		const { at, focus = true } = going;
		going = undefined;
		const side =
			at?.side === "old" && drawn.original !== undefined
				? drawn.original
				: drawn.modified;
		if (at !== undefined) goTo(side, at);
		if (focus) side.focus();
	};

	const sideBySide = (
		parent: HTMLElement,
		shown: Shown,
		look: EditorSettings,
	): Drawn => {
		const strip = document.createElement("div");
		strip.className = "yaa-scroll-marks";
		strip.hidden = !look["editor.scrollMarks"];
		let frame = 0;
		const mark = (view: EditorView) => {
			cancelAnimationFrame(frame);
			frame = requestAnimationFrame(() =>
				drawTicks(
					strip,
					diffChanges(view.state).map((change) => tickOf(view, change)),
				),
			);
		};
		// Both sides are told of once they are made.
		let aligned: ReturnType<typeof alignSides> | undefined;
		const level = [
			sideGaps,
			EditorView.updateListener.of((update) => {
				if (
					update.docChanged ||
					update.geometryChanged ||
					update.transactions.some(({ effects }) => effects.length > 0)
				) {
					aligned?.schedule();
				}
			}),
		];
		const merge = new MergeView({
			parent,
			a: {
				doc: shown.original.text,
				extensions: codeExtensions(shown.original, sideSettings(look), {
					readOnly: true,
					extra: [oldSide, extra.original(), level],
				}),
			},
			b: {
				doc: shown.modified.text,
				extensions: codeExtensions(shown.modified, sideSettings(look), {
					readOnly: shown.readOnly,
					extra: [
						newSide,
						extra.modified(),
						level,
						EditorView.updateListener.of((update) => {
							if (update.docChanged || update.geometryChanged) {
								mark(update.view);
							}
						}),
					],
				}),
			},
			gutter: true,
		});
		parent.append(strip);
		mark(merge.b);
		aligned = alignSides(merge.a, merge.b);
		aligned.schedule();
		const following = [
			follow(host(merge.a, vimHost), shown.original),
			follow(host(merge.b, vimHost), shown.modified),
		];
		return {
			shown,
			unified: false,
			original: merge.a,
			modified: merge.b,
			configure(next) {
				strip.hidden = !next["editor.scrollMarks"];
				for (const view of [merge.a, merge.b]) {
					view.dispatch({
						effects: settingsEffects(sideSettings(next), view.state),
					});
				}
			},
			destroy() {
				cancelAnimationFrame(frame);
				aligned?.destroy();
				for (const one of following) one.dispose();
				merge.destroy();
				strip.remove();
			},
		};
	};

	const unified = (
		parent: HTMLElement,
		shown: Shown,
		look: EditorSettings,
	): Drawn => {
		const view = host(
			new EditorView({
				parent,
				state: EditorState.create({
					doc: shown.modified.text,
					extensions: codeExtensions(shown.modified, look, {
						readOnly: shown.readOnly,
						extra: [
							newSide,
							extra.modified(),
							unifiedMergeView({
								original: shown.original.text,
								mergeControls: false,
							}),
						],
					}),
				}),
			}),
			vimHost,
		);
		const following = follow(view, shown.modified);
		const original = shown.original.onChange((changes) =>
			view.dispatch({ effects: originalDocChangeEffect(view.state, changes) }),
		);
		return {
			shown,
			unified: true,
			original: undefined,
			modified: view,
			configure(next) {
				view.dispatch({ effects: settingsEffects(next, view.state) });
			},
			destroy() {
				following.dispose();
				original.dispose();
				view.destroy();
			},
		};
	};

	// Draws the diff wanted, unless it is the one drawn.
	const draw = () => {
		const parent = element;
		if (parent === undefined || settings === undefined) return;
		const current = untrack(() => drawn);
		if (
			current !== undefined &&
			wanted !== undefined &&
			current.unified === narrow &&
			current.shown.key === wanted.key &&
			current.shown.original === wanted.original &&
			current.shown.modified === wanted.modified &&
			current.shown.readOnly === wanted.readOnly
		) {
			arrive();
			return;
		}
		current?.destroy();
		drawn =
			wanted === undefined
				? undefined
				: (narrow ? unified : sideBySide)(parent, wanted, settings);
		arrive();
	};

	return {
		// The diff's editors, once it is on the page. A diff drawn as one text
		// has no editor for its old side.
		get original(): EditorView | undefined {
			return drawn?.original;
		},
		get modified(): EditorView | undefined {
			return drawn?.modified;
		},
		attach: ((node: HTMLElement) =>
			untrack(() => {
				element = node;
				node.classList.add("yaa-diff");
				narrow = node.clientWidth < UNIFIED_BELOW_PX;
				// The editors and vim's status lines take the keys typed in them.
				const released = captureKeys("editor", () =>
					takesText(views().find((view) => view.hasFocus)),
				)(node);
				const unread = jumpText(() => editorJumpText(views()))(node);
				const resized = new ResizeObserver(() => {
					// Hidden, it has no width to go by.
					if (node.clientWidth === 0) return;
					const next = node.clientWidth < UNIFIED_BELOW_PX;
					if (next === narrow) return;
					narrow = next;
					draw();
				});
				resized.observe(node);
				draw();
				return () => {
					resized.disconnect();
					untrack(() => drawn)?.destroy();
					drawn = undefined;
					element = undefined;
					going = undefined;
					if (typeof released === "function") released();
					if (typeof unread === "function") unread();
				};
			})) satisfies Attachment<HTMLElement>,
		configure(next: EditorSettings) {
			settings = next;
			useVimSettings(next);
			untrack(() => drawn)?.configure(next);
		},
		display(texts: Shown | undefined) {
			wanted = texts;
			draw();
		},
		// Goes to the diff of the tab `key`, to the place in it if one is
		// given, and focuses it unless told not to; now or once it shows.
		goTo(key: string, to: GoTo = {}) {
			going = { ...to, key };
			arrive();
		},
	};
};
