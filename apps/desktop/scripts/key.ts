// A key in keybindings.json form, such as `ctrl+shift+p`, as CDP sends it.
import type { Key } from "./smoke/page.ts";

const MODIFIERS: Readonly<Record<string, number>> = {
	alt: 1,
	ctrl: 2,
	meta: 4,
	shift: 8,
};

// What the DOM calls a named key, with its virtual key code and, for one
// that types, its text.
const NAMED: Readonly<
	Record<string, { key: string; keyCode: number; text?: string }>
> = {
	enter: { key: "Enter", keyCode: 13, text: "\r" },
	escape: { key: "Escape", keyCode: 27 },
	tab: { key: "Tab", keyCode: 9 },
	backspace: { key: "Backspace", keyCode: 8 },
	delete: { key: "Delete", keyCode: 46 },
	space: { key: " ", keyCode: 32, text: " " },
	pageup: { key: "PageUp", keyCode: 33 },
	pagedown: { key: "PageDown", keyCode: 34 },
	arrowleft: { key: "ArrowLeft", keyCode: 37 },
	arrowup: { key: "ArrowUp", keyCode: 38 },
	arrowright: { key: "ArrowRight", keyCode: 39 },
	arrowdown: { key: "ArrowDown", keyCode: 40 },
};

export const keyOf = (chord: string): Key => {
	const parts = chord.split("+");
	const name = parts.pop() ?? "";
	let modifiers = 0;
	for (const part of parts) {
		const bit = MODIFIERS[part];
		if (bit === undefined) throw new Error(`Unknown modifier in ${chord}`);
		modifiers |= bit;
	}
	const named = NAMED[name];
	if (named !== undefined) {
		const { key, keyCode, text } = named;
		const code = name === "space" ? "Space" : key;
		return {
			key,
			code,
			keyCode,
			modifiers,
			...(text !== undefined && modifiers === 0 ? { text } : {}),
		};
	}
	if (!/^[a-z0-9]$/.test(name)) throw new Error(`Unknown key: ${chord}`);
	const shifted = (modifiers & 8) !== 0;
	const key = shifted ? name.toUpperCase() : name;
	return {
		key,
		code: /\d/.test(name) ? `Digit${name}` : `Key${name.toUpperCase()}`,
		keyCode: name.toUpperCase().charCodeAt(0),
		modifiers,
		// Only a key without Ctrl, Alt or Meta types.
		...((modifiers & ~8) === 0 ? { text: key } : {}),
	};
};
