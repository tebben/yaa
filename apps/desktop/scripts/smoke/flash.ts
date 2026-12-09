// Flash jump: S in the editor's vim normal mode opens it, a few letters and
// a label focus a file's row in the files panel, and another jump puts the
// editor's cursor in its text.
import { z } from "zod";
import { type Connection, evaluate } from "../cdp.ts";
import { keyOf } from "../key.ts";
import { median } from "../measure.ts";
import { press, waitFor } from "./page.ts";
import { DOCK } from "./panels.ts";

const FLASH = `document.querySelector("[data-flash]")`;
const ROW = `(${DOCK}).querySelector('[aria-label="Files"] button[title]')`;
const EDITOR = `(${DOCK}).querySelector(".monaco-editor .view-lines")`;
const EDITOR_TEXT = `[...${EDITOR}.querySelectorAll(".view-line")].map((line) => line.textContent).join(" ")`;

const press1 = (page: Connection, chord: string) => press(page, keyOf(chord));

// The label of a match inside the element, if one has a label yet.
const labelIn = (page: Connection, element: string) =>
	evaluate(
		page,
		`(() => {
			const box = (${element}).getBoundingClientRect();
			const inside = (left, top) =>
				left >= box.left && left <= box.right && top >= box.top && top <= box.bottom;
			const label = [...${FLASH}.querySelectorAll(".label")].find((one) => {
				const { left, top, height } = one.getBoundingClientRect();
				return inside(left - 2, top + height / 2);
			});
			return label?.textContent.trim() ?? "";
		})()`,
		z.string(),
	);

// Opens flash and types the word's letters until a match inside the element
// has a label, then presses it.
const jumpInto = async (page: Connection, element: string, word: string) => {
	await press1(page, "s");
	await waitFor(page, FLASH);
	for (const letter of word) {
		await press1(page, letter);
		const label = await labelIn(page, element);
		if (label === "") continue;
		await press1(
			page,
			label === label.toLowerCase() ? label : `shift+${label.toLowerCase()}`,
		);
		await waitFor(page, `!${FLASH}`);
		return;
	}
	throw new Error(`Flash put no label in ${element} for ${word}`);
};

// The first run of letters in the element's text.
const wordIn = (page: Connection, text: string) =>
	evaluate(
		page,
		`((${text}).toLowerCase().match(/[a-z0-9]{3,}/) ?? [""])[0]`,
		z.string(),
	);

// Returns the medians of opening flash and of a key typed in it.
export const useFlash = async (page: Connection) => {
	await waitFor(page, `document.activeElement?.closest(".monaco-editor")`);
	await waitFor(page, ROW);
	await jumpInto(
		page,
		ROW,
		await wordIn(page, `${ROW}.title.split("/").pop()`),
	);
	await waitFor(page, `(${ROW}) === document.activeElement`);
	await jumpInto(page, EDITOR, await wordIn(page, EDITOR_TEXT));
	await waitFor(page, `document.activeElement?.closest(".monaco-editor")`);
	const measures = (name: string) =>
		evaluate(
			page,
			`performance.getEntriesByName(${JSON.stringify(name)}).map((entry) => entry.duration)`,
			z.array(z.number()),
		);
	return {
		openMs: median(await measures("yaa:flash-opened")),
		keyMs: median(await measures("yaa:flash-searched")),
	};
};
