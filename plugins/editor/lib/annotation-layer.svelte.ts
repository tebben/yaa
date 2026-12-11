// The annotations of one of the panel's editors: each shows under its lines,
// and the gutter adds one.
import {
	type Extension,
	type Range,
	RangeSet,
	StateEffect,
	StateField,
	type Text,
} from "@codemirror/state";
import {
	Decoration,
	type DecorationSet,
	EditorView,
	GutterMarker,
	gutter,
	WidgetType,
} from "@codemirror/view";
import { type Annotation, authorName } from "@yaa/contracts/annotations";
import {
	type AnnotatedText,
	type Placed,
	placeAnnotations,
} from "./annotation-places.ts";
import { selectionLines } from "./code-editor.svelte.ts";
import { BLOCK_KEY, type SideBlock, sideBlocks } from "./diff-align.svelte.ts";
import { scrollMarkSource } from "./scroll-marks.svelte.ts";
import type { TextDoc } from "./text-doc.svelte.ts";

// How long typing has to pause before annotations are placed again.
const PLACE_DELAY_MS = 200;

// A text with annotations, as the editor holds it.
export type AnnotatedDoc = AnnotatedText & { doc: TextDoc };

type Lines = { startLine: number; endLine: number };

// What a card's buttons do with its annotation.
export type CardActions = {
	fix(annotation: Annotation): void;
	ask(annotation: Annotation): void;
	dismiss(annotation: Annotation): void;
	// Shows its whole thread, in the review panel.
	open(annotation: Annotation): void;
};

const LABELS = {
	open: "Open",
	sent: "Sent",
	resolved: "Resolved",
	dismissed: "Dismissed",
};

const element = <K extends keyof HTMLElementTagNameMap>(
	tag: K,
	className: string,
	text?: string,
) => {
	const made = document.createElement(tag);
	made.className = className;
	if (text !== undefined) made.textContent = text;
	return made;
};

const kindOf = (annotation: Annotation) => {
	if (annotation.finding !== undefined) {
		return annotation.finding.weight === "must" ? "Must" : "Could";
	}
	return annotation.author.kind === "reviewer" ? "Reviewer" : "Note";
};

// A compact card under the lines: what and who, the suggested change, the
// latest reply, and what can be done (docs/spec/14-review.md).
const card = ({ annotation, stale }: Placed, actions: CardActions) => {
	const box = element("div", "yaa-annotation");
	const head = element("div", "head");
	const kind = kindOf(annotation);
	head.append(
		element("span", `kind ${kind.toLowerCase()}`, kind),
		element(
			"span",
			"title",
			annotation.title ?? annotation.text.split("\n")[0],
		),
		element(
			"span",
			`state ${stale ? "stale" : annotation.state}`,
			stale ? `${LABELS[annotation.state]}, stale` : LABELS[annotation.state],
		),
	);
	const authors = [
		...new Set(
			[
				annotation.author,
				...annotation.replies.map(({ author }) => author),
			].map(authorName),
		),
	].join(", ");
	head.append(element("span", "who", authors));
	box.append(head);
	if (annotation.title !== undefined) {
		box.append(element("p", "body", annotation.text));
	}
	const suggestion = annotation.finding?.suggestion;
	if (suggestion !== undefined) {
		box.append(element("pre", "suggestion", suggestion));
	}
	const latest = annotation.replies.at(-1);
	if (latest !== undefined) {
		const reply = element("p", "reply");
		reply.append(
			element("b", "", `${authorName(latest.author)} `),
			document.createTextNode(latest.text),
		);
		box.append(reply);
	}
	const buttons = element("div", "actions yaa-actions");
	const button = (label: string, run: () => void) => {
		const made = element("button", "yaa-action", label);
		made.type = "button";
		made.addEventListener("mousedown", (event) => event.preventDefault());
		made.addEventListener("click", run);
		buttons.append(made);
	};
	if (annotation.state === "open") {
		button("Fix", () => actions.fix(annotation));
	}
	button("Ask", () => actions.ask(annotation));
	if (annotation.state === "open" && annotation.author.kind !== "you") {
		button("Dismiss", () => actions.dismiss(annotation));
	}
	if (annotation.replies.length > 0) {
		const count = annotation.replies.length;
		button(`${count} ${count === 1 ? "reply" : "replies"}`, () =>
			actions.open(annotation),
		);
	}
	box.append(buttons);
	return box;
};

class Card extends WidgetType {
	readonly placed: Placed;
	readonly actions: CardActions;

	constructor(placed: Placed, actions: CardActions) {
		super();
		this.placed = placed;
		this.actions = actions;
	}

	override eq(other: Card) {
		return (
			other.placed.annotation === this.placed.annotation &&
			other.placed.stale === this.placed.stale
		);
	}

	override toDOM() {
		const zone = element("div", "yaa-annotation-zone");
		zone.setAttribute(BLOCK_KEY, this.placed.annotation.id);
		zone.append(card(this.placed, this.actions));
		return zone;
	}

	// A press on the card is the card's, not the text's.
	override ignoreEvent() {
		return true;
	}
}

class Dot extends GutterMarker {
	override toDOM() {
		return element("span", "yaa-annotation-dot");
	}
}
const dot = new Dot();

// Every other line has a place in the gutter too, where a press adds one.
class Blank extends GutterMarker {
	override toDOM() {
		return element("span", "");
	}
}
const blank = new Blank();
const annotated = Decoration.line({ class: "yaa-annotated" });

// What an editor's state has of annotations: whether its text takes any, and
// those placed in it, which follow the text as it changes.
type Drawn = {
	active: boolean;
	decorations: DecorationSet;
	dots: RangeSet<GutterMarker>;
};
const NONE: Drawn = {
	active: false,
	decorations: Decoration.none,
	dots: RangeSet.empty,
};

const drawing = (
	doc: Text,
	placed: readonly Placed[],
	actions: CardActions,
): Drawn => {
	const decorations: Range<Decoration>[] = [];
	const dots: Range<GutterMarker>[] = [];
	for (const one of placed) {
		for (let number = one.startLine; number <= one.endLine; number += 1) {
			const { from } = doc.line(number);
			decorations.push(annotated.range(from));
			dots.push(dot.range(from));
		}
		decorations.push(
			Decoration.widget({
				widget: new Card(one, actions),
				block: true,
				side: 1,
			}).range(doc.line(one.endLine).to),
		);
	}
	return {
		active: true,
		decorations: Decoration.set(decorations, true),
		dots: RangeSet.of(dots, true),
	};
};

// `annotate` is asked for lines by a press in the gutter: the selected ones
// when it is on one of them. The layer's `extension` goes in the states of
// the editor it is shown in.
export const createAnnotationLayer = (
	annotate: (view: EditorView, lines: Lines) => void,
	actions: CardActions,
) => {
	let view: EditorView | undefined;
	let shown: AnnotatedDoc | undefined;
	let annotations: readonly Annotation[] = [];
	// Where each was last placed in the shown text.
	let places = new Map<string, number>();
	let timer: ReturnType<typeof setTimeout> | undefined;

	// The annotations placed in the text; undefined when it takes none.
	const place = StateEffect.define<readonly Placed[] | undefined>();
	const field = StateField.define<Drawn>({
		create: () => NONE,
		update(drawn, transaction) {
			for (const effect of transaction.effects) {
				if (!effect.is(place)) continue;
				return effect.value === undefined
					? NONE
					: drawing(transaction.state.doc, effect.value, actions);
			}
			return transaction.docChanged
				? {
						active: drawn.active,
						decorations: drawn.decorations.map(transaction.changes),
						dots: drawn.dots.map(transaction.changes),
					}
				: drawn;
		},
		provide: (self) => [
			EditorView.decorations.from(self, (drawn) => drawn.decorations),
			EditorView.editorAttributes.from(self, (drawn) => ({
				class: drawn.active ? "yaa-annotatable" : "",
			})),
		],
	});

	// The text the editor shows now, if it is the one to annotate.
	const current = () =>
		view !== undefined && shown !== undefined ? { view, shown } : undefined;

	const draw = () => {
		clearTimeout(timer);
		if (view === undefined) return;
		const placed =
			shown === undefined
				? undefined
				: placeAnnotations(annotations, shown, view.state.doc.toJSON(), places);
		places = new Map(
			(placed ?? []).map(({ annotation, startLine }) => [
				annotation.id,
				startLine,
			]),
		);
		view.dispatch({ effects: place.of(placed) });
	};

	const extension: Extension = [
		field,
		gutter({
			class: "yaa-annotation-gutter",
			markers: (on) => on.state.field(field).dots,
			lineMarker: (_on, _line, others) => (others.length > 0 ? null : blank),
			initialSpacer: () => dot,
			domEventHandlers: {
				mousedown(on, line, event) {
					if (!(event instanceof MouseEvent) || event.button !== 0)
						return false;
					if (!on.state.field(field).active) return false;
					event.preventDefault();
					const number = on.state.doc.lineAt(line.from).number;
					const selected = selectionLines(on.state);
					annotate(
						on,
						!selected.empty &&
							number >= selected.startLine &&
							number <= selected.endLine
							? selected
							: { startLine: number, endLine: number },
					);
					return true;
				},
			},
		}),
		EditorView.updateListener.of((update) => {
			if (!update.docChanged || update.view !== view) return;
			clearTimeout(timer);
			timer = setTimeout(draw, PLACE_DELAY_MS);
		}),
		// In a diff, the other side makes room for the cards.
		sideBlocks.of((state) => {
			const cards: SideBlock[] = [];
			for (
				const drawn = state.field(field).decorations.iter();
				drawn.value !== null;
				drawn.next()
			) {
				const { widget } = drawn.value.spec;
				if (widget instanceof Card) {
					cards.push({ pos: drawn.from, key: widget.placed.annotation.id });
				}
			}
			return cards;
		}),
		scrollMarkSource.of((state) => {
			const marks = [];
			for (
				const dots = state.field(field).dots.iter();
				dots.value !== null;
				dots.next()
			) {
				marks.push({ from: dots.from, className: "annotation" });
			}
			return marks;
		}),
	];

	return {
		extension,
		// Scrolls to the annotation and puts the cursor on its first line;
		// false when this editor does not show it.
		reveal(id: string): boolean {
			const line = places.get(id);
			const on = current();
			if (line === undefined || on === undefined) return false;
			const { from } = on.view.state.doc.line(
				Math.min(line, on.view.state.doc.lines),
			);
			on.view.dispatch({
				selection: { anchor: from },
				effects: EditorView.scrollIntoView(from, { y: "center" }),
			});
			return true;
		},
		// Takes the editor, the text it shows if that is to be annotated, and
		// the worktree's annotations.
		show(
			on: EditorView | undefined,
			text: AnnotatedDoc | undefined,
			next: readonly Annotation[],
		) {
			if (on !== view || text?.doc !== shown?.doc) places = new Map();
			view = on;
			shown = text;
			annotations = next;
			draw();
		},
	};
};

export type AnnotationLayer = ReturnType<typeof createAnnotationLayer>;
