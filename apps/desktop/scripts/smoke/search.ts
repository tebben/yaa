// Text search.
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { type Connection, evaluate } from "../cdp.ts";
import { editorShows, editorTab } from "./editor.ts";
import { CTRL_SHIFT, ENTER, type Key, press, type, waitFor } from "./page.ts";
import { DOCK } from "./panels.ts";
import { TERMINAL_INPUT } from "./terminal.ts";

export const SEARCH_FILES: Key = {
	key: "S",
	code: "KeyS",
	keyCode: 83,
	modifiers: CTRL_SHIFT,
};
export const J: Key = { key: "j", code: "KeyJ", keyCode: 74, text: "j" };
export const K: Key = { key: "k", code: "KeyK", keyCode: 75, text: "k" };
export const SEARCH_POPUP = `document.querySelector('[role="dialog"][aria-label="Search"]')`;

// From the terminal, a key opens the search popup, whose field takes what is
// typed; the match shows highlighted in the preview. Enter moves to the
// matches, J and K move through them, and Enter opens one in the editor with
// the match selected.
export const useSearch = async (page: Connection, repo: string) => {
	await writeFile(
		join(repo, "haystack.ts"),
		"export const hay = 1;\nexport const needle = 2;\nexport const needles = 3;\n",
	);
	await waitFor(page, TERMINAL_INPUT);
	await evaluate(page, `${TERMINAL_INPUT}.focus()`, z.undefined());
	await press(page, SEARCH_FILES);
	await waitFor(
		page,
		`document.activeElement === ${SEARCH_POPUP}?.querySelector("input")`,
	);
	await type(page, "needle");
	const selected = (line: number) =>
		`${SEARCH_POPUP}.querySelector('[role="option"][aria-selected="true"]')?.title === "haystack.ts:${line}:14"`;
	await waitFor(page, selected(2));
	await waitFor(
		page,
		`${SEARCH_POPUP}.querySelector(".monaco-editor .search-match.selected")`,
	);
	// Enter moves to the matches, where plain keys move and Enter opens.
	await press(page, ENTER);
	await waitFor(page, `document.activeElement?.role === "listbox"`);
	await press(page, J);
	await waitFor(page, selected(3));
	await press(page, K);
	await waitFor(page, selected(2));
	await press(page, ENTER);
	await waitFor(page, `!${SEARCH_POPUP}`);
	await waitFor(page, editorTab("haystack.ts"));
	await waitFor(page, editorShows("needle"));
	await waitFor(
		page,
		`document.activeElement?.closest(".monaco-editor") && (${DOCK}).querySelector(".monaco-editor .selected-text")`,
	);
};
