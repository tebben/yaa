import type { JumpRect } from "@yaa/plugin-api/ui";

// What lays out a field's text, copied onto a stand-in that can be measured:
// a field's value has no nodes of its own to measure.
const LAYOUT = [
	"box-sizing",
	"width",
	"height",
	"padding-top",
	"padding-right",
	"padding-bottom",
	"padding-left",
	"border-top-width",
	"border-right-width",
	"border-bottom-width",
	"border-left-width",
	"border-style",
	"font-family",
	"font-size",
	"font-weight",
	"font-style",
	"font-variant",
	"font-stretch",
	"font-feature-settings",
	"letter-spacing",
	"word-spacing",
	"line-height",
	"text-transform",
	"text-indent",
	"tab-size",
	"overflow-wrap",
	"word-break",
	"direction",
];

// A text field's value as it is laid out on screen, measured through an
// invisible copy of the field over it, until `dispose`.
export const measureField = (
	field: HTMLInputElement | HTMLTextAreaElement,
): {
	rect(start: number, end: number): JumpRect | undefined;
	dispose(): void;
} => {
	const box = field.getBoundingClientRect();
	const style = getComputedStyle(field);
	const copy = document.createElement("div");
	for (const property of LAYOUT) {
		copy.style.setProperty(property, style.getPropertyValue(property));
	}
	Object.assign(copy.style, {
		position: "fixed",
		left: `${box.left}px`,
		top: `${box.top}px`,
		visibility: "hidden",
		pointerEvents: "none",
		overflow: "hidden",
		whiteSpace: field instanceof HTMLTextAreaElement ? "pre-wrap" : "pre",
	});
	const text = document.createTextNode(field.value);
	copy.append(text);
	document.body.append(copy);
	copy.scrollTop = field.scrollTop;
	copy.scrollLeft = field.scrollLeft;
	return {
		rect(start, end) {
			const range = document.createRange();
			range.setStart(text, start);
			range.setEnd(text, end);
			const [first] = range.getClientRects();
			if (first === undefined) return undefined;
			// Scrolled out of the field.
			const inside =
				first.top >= box.top &&
				first.bottom <= box.bottom &&
				first.left >= box.left &&
				first.right <= box.right;
			return inside ? first : undefined;
		},
		dispose: () => copy.remove(),
	};
};
