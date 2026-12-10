import type { JumpRect } from "@yaa/plugin-api/ui";
import {
	arrive,
	closestFocusable,
	editField,
	focusTargetOf,
} from "@yaa/ui/focus";
import { measureField } from "./field-text.ts";
import type { Searchable } from "./flash-labels.ts";
import { JUMP_TEXT, readJumpText } from "./jump-text.ts";

// A run of text on screen that flash jump searches.
export type ScreenText = Searchable & {
	// Where characters `start` to `end` are, undefined when they are hidden.
	rect(start: number, end: number): JumpRect | undefined;
	// Goes to characters `start` to `end`.
	jump(start: number, end: number): void;
};

// Marks flash's own layer, which it does not search.
export const FLASH_LAYER = "data-flash";

// Elements whose text is never on screen as text.
const SKIPPED = new Set([
	"SCRIPT",
	"STYLE",
	"TEMPLATE",
	"NOSCRIPT",
	"TEXTAREA",
]);

// Elements that flow inside a line of text: the text in them and around them
// is searched as one, so a match can cross from one to the next.
const INLINE = new Set([
	"A",
	"ABBR",
	"B",
	"CODE",
	"DEL",
	"EM",
	"I",
	"INS",
	"KBD",
	"MARK",
	"Q",
	"S",
	"SAMP",
	"SMALL",
	"SPAN",
	"STRONG",
	"SUB",
	"SUP",
	"TIME",
	"U",
	"VAR",
]);

const TEXT_INPUTS = new Set(["text", "search", "url", "email", "tel", ""]);

const searchable = (text: string) => ({ text, lower: text.toLowerCase() });

// Whether what the window shows at the middle of the box is the owner's: not
// covered, clipped or scrolled away. Text in an element the pointer passes
// through counts where the element that takes its focus is hit.
const shows = (owner: Element, box: JumpRect) => {
	const x = box.left + box.width / 2;
	const y = box.top + box.height / 2;
	if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) return false;
	const hit = document.elementFromPoint(x, y);
	return (
		hit !== null && (owner.contains(hit) || hit === closestFocusable(owner))
	);
};

const onScreen = (element: Element) => {
	const box = element.getBoundingClientRect();
	return (
		box.width > 0 &&
		box.height > 0 &&
		box.bottom > 0 &&
		box.right > 0 &&
		box.top < innerHeight &&
		box.left < innerWidth
	);
};

// The element a text node's line belongs to: its nearest parent that is not
// inline.
const lineOf = (node: Text): Element | null => {
	let element: Element | null = node.parentElement;
	while (element !== null && INLINE.has(element.tagName)) {
		const parent: Element | null = element.parentElement;
		if (parent === null) break;
		element = parent;
	}
	return element;
};

// A line of text nodes, searched as one.
const nodesText = (nodes: readonly Text[]): ScreenText => {
	const starts: number[] = [];
	let text = "";
	for (const node of nodes) {
		starts.push(text.length);
		text += node.data;
	}
	// The node and offset of a character, the earlier node at a boundary for
	// an end.
	const at = (offset: number, end: boolean): [Text, number] => {
		for (let index = nodes.length - 1; index >= 0; index--) {
			const start = starts[index] ?? 0;
			const node = nodes[index];
			if (node === undefined) continue;
			if (start < offset || (start === offset && !end) || index === 0) {
				return [node, offset - start];
			}
		}
		throw new Error("A line of text has no nodes");
	};
	const range = (start: number, end: number) => {
		const made = document.createRange();
		made.setStart(...at(start, false));
		made.setEnd(...at(end, true));
		return made;
	};
	return {
		...searchable(text),
		rect(start, end) {
			const made = range(start, end);
			const box = [...made.getClientRects()].find((one) => one.width > 0);
			const owner = made.startContainer.parentElement;
			return box !== undefined && owner !== null && shows(owner, box)
				? box
				: undefined;
		},
		jump(start) {
			const owner = at(start, false)[0].parentElement;
			const target = owner && focusTargetOf(owner);
			if (target) arrive(target, { focusVisible: true, preventScroll: true });
		},
	};
};

// A text field's value, which a jump puts the cursor in, to edit.
const fieldText = (
	field: HTMLInputElement | HTMLTextAreaElement,
	measures: { dispose(): void }[],
): ScreenText => {
	const measured = measureField(field);
	measures.push(measured);
	return {
		...searchable(field.value),
		rect(start, end) {
			const box = measured.rect(start, end);
			return box && shows(field, box) ? box : undefined;
		},
		jump(start) {
			editField(field, { focusVisible: true });
			field.setSelectionRange(start, start);
		},
	};
};

// The lines of a widget that says what text it shows.
const widgetText = (element: Element): ScreenText[] => {
	const read = readJumpText(element);
	if (read === undefined) return [];
	return read.lines.map((line, index) => ({
		...searchable(line),
		rect(start, end) {
			const box = read.rect(index, start, end);
			return box && shows(element, box) ? box : undefined;
		},
		jump: (start, end) => read.jump(index, start, end),
	}));
};

// The text on screen as flash opens, from the page's text, its text fields
// and the widgets that say what they show; read once, as measuring is the
// slow part. Measures that outlive the read go with `dispose`.
export const readScreen = (root: Element = document.body) => {
	const texts: ScreenText[] = [];
	const measures: { dispose(): void }[] = [];
	const outside = `[${JUMP_TEXT}] *, [${FLASH_LAYER}] *`;

	for (const element of root.querySelectorAll(`[${JUMP_TEXT}]`)) {
		if (onScreen(element)) texts.push(...widgetText(element));
	}
	for (const field of root.querySelectorAll("input, textarea")) {
		const usable =
			(field instanceof HTMLTextAreaElement ||
				(field instanceof HTMLInputElement && TEXT_INPUTS.has(field.type))) &&
			field.value !== "" &&
			!field.matches(outside) &&
			onScreen(field);
		if (usable) texts.push(fieldText(field, measures));
	}

	const shown = new Map<Element, boolean>();
	const lineShown = (line: Element) => {
		let known = shown.get(line);
		if (known === undefined) {
			known = onScreen(line);
			shown.set(line, known);
		}
		return known;
	};
	const walker = document.createTreeWalker(
		root,
		NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
		{
			acceptNode(node) {
				if (node instanceof Text) return NodeFilter.FILTER_ACCEPT;
				if (
					node instanceof Element &&
					(SKIPPED.has(node.tagName) ||
						node.hasAttribute(JUMP_TEXT) ||
						node.hasAttribute(FLASH_LAYER) ||
						node.hasAttribute("inert"))
				) {
					return NodeFilter.FILTER_REJECT;
				}
				return NodeFilter.FILTER_SKIP;
			},
		},
	);
	let line: Element | null = null;
	let nodes: Text[] = [];
	const flush = () => {
		if (nodes.some((node) => node.data.trim() !== "")) {
			texts.push(nodesText(nodes));
		}
		nodes = [];
	};
	for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
		if (!(node instanceof Text)) continue;
		const its = lineOf(node);
		if (its !== line) {
			flush();
			line = its;
		}
		if (its !== null && lineShown(its)) nodes.push(node);
	}
	flush();

	return {
		texts,
		dispose() {
			for (const measure of measures) measure.dispose();
		},
	};
};

// Where focus is, for the nearest matches to be labelled first and a jump to
// glide from: the cursor of a widget that says where it is, or the focused
// element.
export const focusRect = (): JumpRect | undefined => {
	const focused = document.activeElement;
	if (focused === null || focused === document.body) return undefined;
	const widget = focused.closest(`[${JUMP_TEXT}]`);
	const cursor = widget && readJumpText(widget)?.cursor?.();
	return cursor ?? focused.getBoundingClientRect();
};
