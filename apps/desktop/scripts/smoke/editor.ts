// The editor and quick open.
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Connection } from "../cdp.ts";
import { poll } from "./app.ts";
import { fileRow } from "./files.ts";
import {
	clickElement,
	ENTER,
	ESCAPE,
	type Key,
	OPEN_PALETTE,
	PALETTE,
	press,
	SLASH,
	type,
	waitFor,
} from "./page.ts";
import { DOCK } from "./panels.ts";

export const CTRL = 2;
export const QUICK_OPEN: Key = {
	key: "p",
	code: "KeyP",
	keyCode: 80,
	modifiers: CTRL,
};

export const editorTab = (path: string) =>
	`(${DOCK}).querySelector('[role="tab"][title="${path}"]')`;

export const editorShows = (text: string) =>
	`(${DOCK}).querySelector(".monaco-editor .view-lines")?.textContent.includes(${JSON.stringify(text)})`;

export const VIM_INSERT: Key = {
	key: "i",
	code: "KeyI",
	keyCode: 73,
	text: "i",
};
export const VIM_COMMAND: Key = {
	key: ":",
	code: "Semicolon",
	keyCode: 186,
	modifiers: 8,
	text: ":",
};
export const VIM_PROMPT = `document.activeElement?.closest(".vim")`;

// Quick open: types `query` and opens the first match, once it is `file`.
export const quickOpen = async (
	page: Connection,
	query: string,
	file: string,
) => {
	await press(page, QUICK_OPEN);
	await waitFor(
		page,
		`document.activeElement === document.querySelector('[role="dialog"][aria-label="Go to file"] input')`,
	);
	await type(page, query);
	await waitFor(
		page,
		`document.querySelector('[role="option"]')?.textContent.includes(${JSON.stringify(file)})`,
	);
	await press(page, ENTER);
};

// A click in the files panel previews a file; Enter moves into the editor,
// where / searches in the file and vim keys type into it and save it; quick
// open opens another, which the files tree then selects.
export const useEditor = async (page: Connection, repo: string) => {
	const first = join(repo, "first.ts");
	await writeFile(first, "export const first = 1;\n");
	await writeFile(join(repo, "second.ts"), "export const second = 2;\n");
	await clickElement(page, fileRow("first.ts"));
	await waitFor(page, editorShows("first"));
	await waitFor(page, `document.activeElement === ${fileRow("first.ts")}`);
	await press(page, ENTER);
	await waitFor(page, `document.activeElement?.closest(".monaco-editor")`);
	await press(page, SLASH);
	await waitFor(page, VIM_PROMPT);
	await press(page, ESCAPE);
	await waitFor(page, `document.activeElement?.closest(".monaco-editor")`);
	await press(page, VIM_INSERT);
	await type(page, "typed");
	await press(page, ESCAPE);
	await press(page, VIM_COMMAND);
	await waitFor(page, VIM_PROMPT);
	await type(page, "w");
	await press(page, ENTER);
	await poll("the saved file", async () =>
		(await readFile(first, "utf8")).startsWith("typedexport")
			? true
			: undefined,
	);
	await quickOpen(page, "second", "second.ts");
	await waitFor(page, editorShows("second"));
	await waitFor(page, editorTab("first.ts"));
	// The files tree selects the file the editor came to show.
	await waitFor(
		page,
		`${fileRow("second.ts")}?.classList.contains("yaa-row-selected")`,
	);
	await press(page, OPEN_PALETTE);
	await waitFor(page, PALETTE);
	await type(page, "Go to Files panel");
	await press(page, ENTER);
	await waitFor(page, `document.activeElement === ${fileRow("second.ts")}`);
	await press(page, ENTER);
	await waitFor(page, `document.activeElement?.closest(".monaco-editor")`);
};
