import { ChangeSet, Text } from "@codemirror/state";
import { createSubscriber } from "svelte/reactivity";
import { type Language, languageOf } from "./languages.ts";
import { textEdits } from "./text-edits.ts";

// Who made a change: the editor that typed it, so it is not told of its own.
export type ChangeOrigin = object | undefined;

type Listener = (changes: ChangeSet, origin: ChangeOrigin) => void;

// A text the editor holds, apart from any editor that shows it: a file's, or
// one side of a diff. Editors that show it follow its changes and make their
// own through it, so two of them never differ. Lines break with `\n` in it,
// whatever the file has.
export type TextDoc = {
	readonly path: string;
	readonly language: Language | undefined;
	readonly text: Text;
	// The text as the file has it, with its own line breaks and byte order
	// mark.
	value(): string;
	lines(): string[];
	// Takes a change an editor made.
	change(changes: ChangeSet, origin?: ChangeOrigin): void;
	// Makes `value` the text with the smallest edits, so editors keep their
	// cursor and place in what did not change. Returns whether it differed.
	set(value: string): boolean;
	onChange(listener: Listener): { dispose(): void };
};

const BOM = "﻿";

export const createTextDoc = (path: string, value: string): TextDoc => {
	const bom = value.startsWith(BOM);
	const plain = bom ? value.slice(1) : value;
	// The file's line break is its first one.
	const eol = /\r\n|\r|\n/.exec(plain)?.[0] ?? "\n";
	let text = Text.of(plain.split(/\r\n|\r|\n/));
	const listeners = new Set<Listener>();
	const change = (changes: ChangeSet, origin?: ChangeOrigin) => {
		if (changes.empty) return;
		text = changes.apply(text);
		for (const listener of [...listeners]) listener(changes, origin);
	};
	return {
		path,
		language: languageOf(path),
		get text() {
			return text;
		},
		value: () => (bom ? BOM : "") + text.sliceString(0, text.length, eol),
		lines: () => text.toJSON(),
		change,
		set(next) {
			const wanted = next.replace(/^﻿/, "").replace(/\r\n?/g, "\n");
			const edits = textEdits(text.toString(), wanted);
			if (edits.length === 0) return false;
			change(
				ChangeSet.of(
					edits.map(({ start, end, text: insert }) => ({
						from: start,
						to: end,
						insert,
					})),
					text.length,
				),
			);
			return true;
		},
		onChange(listener) {
			listeners.add(listener);
			return { dispose: () => void listeners.delete(listener) };
		},
	};
};

// A doc's text as reactive state: it reads anew as the text changes.
export const liveText = (doc: TextDoc): (() => string) => {
	const subscribe = createSubscriber((update) => {
		const listening = doc.onChange(update);
		return () => listening.dispose();
	});
	return () => {
		subscribe();
		return doc.text.toString();
	};
};
