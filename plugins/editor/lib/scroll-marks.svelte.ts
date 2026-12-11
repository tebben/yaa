import { getChunks } from "@codemirror/merge";
import { getSearchQuery, searchPanelOpen } from "@codemirror/search";
import { type EditorState, type Extension, Facet } from "@codemirror/state";
import { type EditorView, ViewPlugin, type ViewUpdate } from "@codemirror/view";

// Marks beside an editor's scrollbar that say where in the whole text
// something is: search matches, annotations, a diff's changes.

export type ScrollMark = { from: number; to?: number; className: string };

// What has marks to show, for a state.
export const scrollMarkSource =
	Facet.define<(state: EditorState) => readonly ScrollMark[]>();

// The most marks one source gives.
const MOST = 1000;

// A mark's place and size, as parts of the whole height.
export type Tick = { top: number; height: number; className: string };

export const drawTicks = (strip: HTMLElement, ticks: readonly Tick[]) => {
	strip.replaceChildren(
		...ticks.map(({ top, height, className }) => {
			const tick = document.createElement("i");
			tick.className = className;
			tick.style.top = `${top * 100}%`;
			tick.style.height = `${height * 100}%`;
			return tick;
		}),
	);
};

// Where a range of an editor's text is in its whole height.
export const tickOf = (
	view: EditorView,
	{ from, to = from, className }: ScrollMark,
): Tick => {
	const total = Math.max(view.contentHeight, 1);
	const length = view.state.doc.length;
	const top = view.lineBlockAt(Math.min(from, length)).top;
	const bottom = view.lineBlockAt(Math.min(Math.max(to, from), length)).bottom;
	return { top: top / total, height: (bottom - top) / total, className };
};

const searchMatches = (state: EditorState): ScrollMark[] => {
	if (!searchPanelOpen(state)) return [];
	const query = getSearchQuery(state);
	if (!query.valid) return [];
	const found: ScrollMark[] = [];
	const cursor = query.getCursor(state);
	for (
		let next = cursor.next();
		next.done !== true && found.length < MOST;
		next = cursor.next()
	) {
		found.push({ from: next.value.from, className: "match" });
	}
	return found;
};

// The changed lines of the side of a diff an editor shows, or of both in a
// unified one.
export const diffChanges = (state: EditorState): ScrollMark[] => {
	const diff = getChunks(state);
	if (diff === null) return [];
	return diff.chunks.slice(0, MOST).map((chunk) =>
		diff.side === "a"
			? { from: chunk.fromA, to: chunk.endA, className: "removed" }
			: {
					from: chunk.fromB,
					to: chunk.endB,
					className: chunk.fromB === chunk.toB ? "removed" : "added",
				},
	);
};

// For an editor that scrolls its own text.
export const scrollMarks: Extension = [
	scrollMarkSource.of(searchMatches),
	scrollMarkSource.of(diffChanges),
	ViewPlugin.fromClass(
		class {
			private readonly strip = document.createElement("div");
			private readonly view: EditorView;

			constructor(view: EditorView) {
				this.view = view;
				this.strip.className = "yaa-scroll-marks";
				view.dom.append(this.strip);
				this.measure();
			}

			update(update: ViewUpdate) {
				if (
					update.docChanged ||
					update.geometryChanged ||
					update.transactions.some(({ effects }) => effects.length > 0)
				) {
					this.measure();
				}
			}

			private measure() {
				this.view.requestMeasure({
					key: this,
					read: (view) => ({
						top: view.scrollDOM.offsetTop,
						height: view.scrollDOM.clientHeight,
						ticks: view.state
							.facet(scrollMarkSource)
							.flatMap((source) => source(view.state))
							.map((mark) => tickOf(view, mark)),
					}),
					write: ({ top, height, ticks }) => {
						this.strip.style.top = `${top}px`;
						this.strip.style.bottom = "auto";
						this.strip.style.height = `${height}px`;
						drawTicks(this.strip, ticks);
					},
				});
			}

			destroy() {
				this.strip.remove();
			}
		},
	),
];
