import { getChunks } from "@codemirror/merge";
import {
	type EditorState,
	Facet,
	StateEffect,
	StateField,
} from "@codemirror/state";
import {
	Decoration,
	type DecorationSet,
	EditorView,
	WidgetType,
} from "@codemirror/view";

// Keeps the two sides of a diff level where one of them has something under
// a line that the other has not, such as an annotation's card: the other
// side gets as much room at the same line. CodeMirror's merge view levels
// the sides only where a change ends.

// Something under a line of one side. Its element has `BLOCK_KEY` set to
// its key, by which its height is known once it has been on screen.
export type SideBlock = { pos: number; key: string };
export const sideBlocks =
	Facet.define<(state: EditorState) => readonly SideBlock[]>();
export const BLOCK_KEY = "data-yaa-block";

// What a block is taken to be high before it has been on screen.
const ESTIMATE_PX = 72;

type Gap = { pos: number; height: number };
const setGaps = StateEffect.define<readonly Gap[]>();

class Room extends WidgetType {
	readonly height: number;

	constructor(height: number) {
		super();
		this.height = height;
	}

	override eq(other: Room) {
		return other.height === this.height;
	}

	override toDOM() {
		const room = document.createElement("div");
		room.style.height = `${this.height}px`;
		return room;
	}

	override get estimatedHeight() {
		return this.height;
	}
}

// The room a side has for the other side's blocks.
export const sideGaps = StateField.define<DecorationSet>({
	create: () => Decoration.none,
	update(gaps, transaction) {
		for (const effect of transaction.effects) {
			if (!effect.is(setGaps)) continue;
			return Decoration.set(
				effect.value.map(({ pos, height }) =>
					Decoration.widget({
						widget: new Room(height),
						block: true,
						side: 1,
					}).range(pos),
				),
				true,
			);
		}
		return gaps.map(transaction.changes);
	},
	provide: (self) => EditorView.decorations.from(self),
});

// Levels the sides `a` and `b` of a merge view, whose states have
// `sideGaps`. `schedule` is to be called when either changes.
export const alignSides = (a: EditorView, b: EditorView) => {
	const heights = new Map<string, number>();
	let frame = 0;
	let drawn = "";

	const measure = (view: EditorView) => {
		for (const block of view.contentDOM.querySelectorAll(`[${BLOCK_KEY}]`)) {
			const key = block.getAttribute(BLOCK_KEY);
			const { height } = block.getBoundingClientRect();
			if (key !== null && height > 0) heights.set(key, Math.round(height));
		}
	};

	// Where the other side has the place `pos` of the side `from`; undefined
	// in a change, where the merge view levels the sides itself.
	const across = (from: "a" | "b", pos: number) => {
		let shift = 0;
		for (const chunk of getChunks(b.state)?.chunks ?? []) {
			const [start, end, length] =
				from === "a"
					? [chunk.fromA, chunk.toA, chunk.toB - chunk.fromB]
					: [chunk.fromB, chunk.toB, chunk.toA - chunk.fromA];
			if (pos < start) break;
			if (pos < end) return undefined;
			shift += length - (end - start);
		}
		return pos + shift;
	};

	const gapsFor = (from: "a" | "b", own: EditorView, other: EditorView) =>
		own.state
			.facet(sideBlocks)
			.flatMap((blocks) => blocks(own.state))
			.flatMap(({ pos, key }): Gap[] => {
				const at = across(from, pos);
				return at === undefined
					? []
					: [
							{
								pos: Math.min(at, other.state.doc.length),
								height: heights.get(key) ?? ESTIMATE_PX,
							},
						];
			});

	const level = () => {
		measure(a);
		measure(b);
		const inA = gapsFor("b", b, a);
		const inB = gapsFor("a", a, b);
		const next = JSON.stringify([inA, inB]);
		if (next === drawn) return;
		drawn = next;
		a.dispatch({ effects: setGaps.of(inA) });
		b.dispatch({ effects: setGaps.of(inB) });
	};

	return {
		schedule() {
			cancelAnimationFrame(frame);
			frame = requestAnimationFrame(level);
		},
		destroy() {
			cancelAnimationFrame(frame);
		},
	};
};
