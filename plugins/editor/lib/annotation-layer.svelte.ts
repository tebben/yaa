// The annotations of one Monaco editor: each shows under its lines, and the
// gutter adds one.
import type { Annotation } from "@yaa/contracts/annotations";
import { editor } from "monaco-editor/editor";
import {
	type AnnotatedText,
	type Placed,
	placeAnnotations,
	selectedLines,
} from "./annotation-places.ts";
import "./annotations.css";

// How long typing has to pause before annotations are placed again.
const PLACE_DELAY_MS = 200;

// A text with annotations, and the model that holds it.
export type AnnotatedModel = AnnotatedText & { model: editor.ITextModel };

const LABELS = { open: "Open", sent: "Sent", resolved: "Resolved" };

const widget = ({ annotation, stale }: Placed) => {
	const box = document.createElement("div");
	box.className = "yaa-annotation";
	const state = document.createElement("span");
	state.className = `state ${stale ? "stale" : annotation.state}`;
	state.textContent = stale
		? `${LABELS[annotation.state]}, stale`
		: LABELS[annotation.state];
	const text = document.createElement("p");
	text.textContent = annotation.text;
	box.append(state, text);
	return box;
};

// `annotate` is asked for lines by a press in the gutter: the selected ones
// when it is on one of them.
export const createAnnotationLayer = (
	target: editor.ICodeEditor,
	annotate: (lines: { startLine: number; endLine: number }) => void,
) => {
	let shown: AnnotatedModel | undefined;
	let annotations: readonly Annotation[] = [];
	// Where each was last placed in the shown text.
	let places = new Map<string, number>();
	let zones: string[] = [];
	let observers: ResizeObserver[] = [];
	let timer: ReturnType<typeof setTimeout> | undefined;
	const marks = target.createDecorationsCollection();
	const pointed = target.createDecorationsCollection();

	// The text the editor shows now, if it is the one to annotate.
	const current = () =>
		shown !== undefined && target.getModel() === shown.model
			? shown
			: undefined;

	const draw = () => {
		clearTimeout(timer);
		for (const observer of observers) observer.disconnect();
		observers = [];
		const text = current();
		const placed = text
			? placeAnnotations(
					annotations,
					text,
					text.model.getLinesContent(),
					places,
				)
			: [];
		places = new Map(
			placed.map(({ annotation, startLine }) => [annotation.id, startLine]),
		);
		marks.set(
			placed.map(({ startLine, endLine }) => ({
				range: {
					startLineNumber: startLine,
					startColumn: 1,
					endLineNumber: endLine,
					endColumn: 1,
				},
				options: {
					isWholeLine: true,
					className: "yaa-annotated",
					glyphMarginClassName: "yaa-annotation-mark",
				},
			})),
		);
		target.changeViewZones((accessor) => {
			for (const zone of zones) accessor.removeZone(zone);
			zones = placed.map((one) => {
				const node = document.createElement("div");
				node.className = "yaa-annotation-zone";
				const box = widget(one);
				box.style.maxWidth = `${target.getLayoutInfo().contentWidth}px`;
				node.append(box);
				const zone: editor.IViewZone = {
					afterLineNumber: one.endLine,
					heightInLines: 2,
					domNode: node,
				};
				const id = accessor.addZone(zone);
				// The text wraps to the editor's width, which sets the height.
				const observer = new ResizeObserver(() => {
					// Monaco takes a zone out of sight off the page.
					if (box.offsetHeight === 0) return;
					const style = getComputedStyle(box);
					zone.heightInPx =
						box.offsetHeight +
						Number.parseFloat(style.marginTop) +
						Number.parseFloat(style.marginBottom);
					target.changeViewZones((changed) => changed.layoutZone(id));
				});
				observer.observe(box);
				observers.push(observer);
				return id;
			});
		});
	};

	const subscriptions = [
		target.onDidChangeModel(() => {
			places = new Map();
			pointed.clear();
			draw();
		}),
		target.onDidChangeModelContent(() => {
			clearTimeout(timer);
			timer = setTimeout(draw, PLACE_DELAY_MS);
		}),
		target.onDidLayoutChange(draw),
		target.onMouseMove(({ target: at }) => {
			const line = at.position?.lineNumber;
			pointed.set(
				current() === undefined || line === undefined
					? []
					: [
							{
								range: {
									startLineNumber: line,
									startColumn: 1,
									endLineNumber: line,
									endColumn: 1,
								},
								options: { glyphMarginClassName: "yaa-annotation-add" },
							},
						],
			);
		}),
		target.onMouseLeave(() => pointed.clear()),
		target.onMouseDown(({ event, target: at }) => {
			const line = at.position?.lineNumber;
			if (
				!event.leftButton ||
				at.type !== editor.MouseTargetType.GUTTER_GLYPH_MARGIN ||
				line === undefined ||
				current() === undefined
			) {
				return;
			}
			event.preventDefault();
			const selection = target.getSelection();
			const selected =
				selection && !selection.isEmpty()
					? selectedLines(selection)
					: undefined;
			annotate(
				selected !== undefined &&
					line >= selected.startLine &&
					line <= selected.endLine
					? selected
					: { startLine: line, endLine: line },
			);
		}),
	];

	return {
		show(text: AnnotatedModel | undefined, next: readonly Annotation[]) {
			if (text?.model !== shown?.model) places = new Map();
			shown = text;
			annotations = next;
			draw();
		},
		dispose() {
			for (const subscription of subscriptions) subscription.dispose();
			shown = undefined;
			pointed.clear();
			draw();
		},
	};
};
