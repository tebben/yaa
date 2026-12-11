import { EditorView, ViewPlugin } from "@codemirror/view";
import { lineSpans, type Span } from "./highlight.svelte.ts";
import { enclosingLines } from "./indentation.ts";

// The most lines kept at the top.
const MOST = 5;

// A line's text in its colours. A span that lies inside the one before it,
// as a bracket does in its token, takes over there.
const coloured = (text: string, spans: readonly Span[]): Node[] => {
	const classes = new Array<string>(text.length).fill("");
	for (const { from, to, className } of spans)
		classes.fill(className, from, to);
	const nodes: Node[] = [];
	for (let from = 0; from < text.length; ) {
		const className = classes[from] ?? "";
		let to = from + 1;
		while (to < text.length && classes[to] === className) to += 1;
		const part = document.createElement("span");
		part.className = className;
		part.textContent = text.slice(from, to);
		nodes.push(part);
		from = to;
	}
	return nodes;
};

// Sticky scroll: the lines that enclose the first line on screen stay at the
// top of the editor, told by indentation, and a click goes to one.
export const stickyScroll = ViewPlugin.fromClass(
	class {
		private readonly box = document.createElement("div");
		private readonly view: EditorView;
		private shown = "";
		private readonly scrolled = () => this.measure();

		constructor(view: EditorView) {
			this.view = view;
			this.box.className = "yaa-sticky";
			this.box.hidden = true;
			view.dom.append(this.box);
			view.scrollDOM.addEventListener("scroll", this.scrolled, {
				passive: true,
			});
			this.measure();
		}

		// Any change may bring a line's colours, which are read bit by bit.
		update() {
			this.measure();
		}

		private measure() {
			this.view.requestMeasure({
				key: this,
				read: (view) => {
					const { doc, tabSize } = view.state;
					const lineAt = (index: number) =>
						index >= 0 && index < doc.lines
							? doc.line(index + 1).text
							: undefined;
					// The first line on screen moves down as lines are kept above it.
					let lines: number[] = [];
					for (let pass = 0; pass <= MOST; pass += 1) {
						const top =
							view.scrollDOM.scrollTop + lines.length * view.defaultLineHeight;
						const first =
							doc.lineAt(view.lineBlockAtHeight(top).from).number - 1;
						const next = enclosingLines(lineAt, first, tabSize, MOST);
						if (next.length <= lines.length) break;
						lines = next;
					}
					const left =
						view.contentDOM.getBoundingClientRect().left -
						view.dom.getBoundingClientRect().left;
					return {
						lines,
						left,
						// Under the search line, when that is open.
						top: view.scrollDOM.offsetTop,
						texts: lines.map((line) => lineAt(line) ?? ""),
						spans: lines.map((line) => lineSpans(view, line + 1)),
					};
				},
				write: ({ lines, left, top, texts, spans }, view) => {
					const colours = spans.map((line) => line.length).join(",");
					const key = `${left}\n${top}\n${lines.join(",")}\n${colours}\n${texts.join("\n")}`;
					if (key === this.shown) return;
					this.shown = key;
					this.box.hidden = lines.length === 0;
					this.box.style.top = `${top}px`;
					this.box.style.paddingLeft = `${left}px`;
					this.box.replaceChildren(
						...lines.map((line, index) => {
							const row = document.createElement("div");
							row.className = "yaa-sticky-line";
							row.append(...coloured(texts[index] ?? "", spans[index] ?? []));
							row.addEventListener("mousedown", (event) => {
								event.preventDefault();
								const at = view.state.doc.line(line + 1).from;
								view.dispatch({
									selection: { anchor: at },
									effects: EditorView.scrollIntoView(at, { y: "center" }),
								});
								view.focus();
							});
							return row;
						}),
					);
				},
			});
		}

		destroy() {
			this.view.scrollDOM.removeEventListener("scroll", this.scrolled);
			this.box.remove();
		}
	},
);
