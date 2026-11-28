// The leader menu: opening it, walking its groups and running a command.
import type { Connection } from "../cdp.ts";
import { keyOf } from "../key.ts";
import { press, waitFor } from "./page.ts";

const MENU = `document.querySelector('[aria-label="Leader menu"]')`;
const PROJECTS = `document.querySelector('nav[aria-label="Projects"]')`;

const rowNamed = (name: string) =>
	`[...(${MENU}?.querySelectorAll("button") ?? [])].some((row) => row.textContent.includes(${JSON.stringify(name)}))`;

const keys = async (page: Connection, ...chords: string[]) => {
	for (const chord of chords) await press(page, keyOf(chord));
};

// Space on a focused button opens the menu; Backspace and Escape walk back
// out of it, and a sequence runs its command.
export const useLeaderMenu = async (page: Connection) => {
	await keys(page, "space");
	await waitFor(page, rowNamed("+git"));
	await keys(page, "g");
	await waitFor(page, rowNamed("Stage all changes"));
	await keys(page, "backspace");
	await waitFor(page, rowNamed("+git"));
	await keys(page, "escape");
	await waitFor(page, `!${MENU}`);
	await keys(page, "space", "u", "m");
	await waitFor(page, `!${MENU} && !${PROJECTS}`);
	await keys(page, "alt+space", "u", "m");
	await waitFor(page, PROJECTS);
};
