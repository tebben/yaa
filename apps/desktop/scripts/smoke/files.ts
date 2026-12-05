// The files panel.
import { access, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Connection } from "../cdp.ts";
import {
	clickElement,
	ENTER,
	ESCAPE,
	type Key,
	press,
	SLASH,
	type,
	waitFor,
} from "./page.ts";
import { DOCK } from "./panels.ts";

export const NEW_FILE: Key = { key: "n", code: "KeyN", keyCode: 78, text: "n" };
export const DELETE_FILE: Key = {
	key: "d",
	code: "KeyD",
	keyCode: 68,
	text: "d",
};

export const fileRow = (path: string) =>
	`(${DOCK}).querySelector('[aria-label="Files"] button[title="${path}"]')`;

// In the files panel the palette opened: a file made outside the app appears,
// and one is created and deleted by keys.
export const useFilesPanel = async (page: Connection, repo: string) => {
	await waitFor(page, `(${DOCK}).querySelector('[aria-label="Files"]')`);
	await writeFile(join(repo, "outside.txt"), "");
	await clickElement(page, fileRow("outside.txt"));
	await press(page, SLASH);
	await waitFor(
		page,
		`document.activeElement?.getAttribute("aria-label") === "Filter files"`,
	);
	await press(page, ESCAPE);
	await clickElement(page, fileRow("outside.txt"));
	await press(page, NEW_FILE);
	await waitFor(
		page,
		`document.activeElement?.getAttribute("aria-label") === "New file or folder path"`,
	);
	await type(page, "made/by-keys.txt");
	await press(page, ENTER);
	await waitFor(
		page,
		`document.activeElement === ${fileRow("made/by-keys.txt")}`,
	);
	const made = join(repo, "made", "by-keys.txt");
	await access(made);
	await press(page, DELETE_FILE);
	await waitFor(
		page,
		`document.activeElement?.textContent.trim() === "Delete"`,
	);
	await press(page, ENTER);
	await waitFor(page, `!${fileRow("made/by-keys.txt")}`);
	await access(made).then(
		() => {
			throw new Error(`${made} is still there after deleting`);
		},
		() => undefined,
	);
};
