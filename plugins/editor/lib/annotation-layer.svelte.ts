// The annotations of one Monaco editor: each shows under its lines, and the
// gutter adds one.
import { type Annotation, authorName } from "@yaa/contracts/annotations";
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
const widget = ({ annotation, stale }: Placed, actions: CardActions) => {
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
	const buttons = element("div", "actions");
	const button = (label: string, run: () => void) => {
		const made = element("button", "", label);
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

// `annotate` is asked for lines by a press in the gutter: the selected ones
// when it is on one of them.
export const createAnnotationLayer = (
	target: editor.ICodeEditor,
	annotate: (lines: { startLine: number; endLine: number }) => void,
	actions: CardActions,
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
				const box = widget(one, actions);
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
		// Scrolls to the annotation and puts the cursor on its first line;
		// false when this editor does not show it.
		reveal(id: string): boolean {
			const line = places.get(id);
			if (line === undefined || current() === undefined) return false;
			target.revealLineInCenterIfOutsideViewport(line);
			target.setPosition({ lineNumber: line, column: 1 });
			return true;
		},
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
