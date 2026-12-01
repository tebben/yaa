// The leader menu: opening it, walking its groups and running a command, and
// the widgets that keep or give up the leader.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { Connection } from "../cdp.ts";
import { keyOf } from "../key.ts";
import { poll } from "./app.ts";
import { ENTER, press, type, waitFor } from "./page.ts";
import { TERMINAL_INPUT } from "./terminal.ts";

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
	await waitFor(
		page,
		`!${MENU} && !${PROJECTS} && document.querySelector('button[aria-label="Settings"]')`,
	);
	await keys(page, "alt+space", "u", "m");
	await waitFor(page, `(${PROJECTS})?.contains(document.activeElement)`);
	await keys(page, "space", "tab");
	await waitFor(page, rowNamed("Previous section"));
	await keys(page, "s");
	await waitFor(page, `document.querySelector('nav[aria-label="Settings"]')`);
	await keys(page, "space", "tab", "tab");
	await waitFor(page, PROJECTS);
};

// In vim's normal mode Space opens the menu, unless a command is half typed.
export const useLeaderInEditor = async (page: Connection) => {
	await waitFor(page, `document.activeElement?.closest(".monaco-editor")`);
	await keys(page, "space");
	await waitFor(page, rowNamed("+git"));
	await keys(page, "escape");
	await waitFor(page, `!${MENU}`);
	// `d` waits for a motion, which Space is.
	await keys(page, "d", "space");
	await waitFor(page, `!${MENU}`);
	await keys(page, "u");
};

// Escape leaves the terminal's insert mode, where Space then opens the menu
// and typing does not reach the shell; I goes back in, Shift Escape reaches
// the program, and focus coming back by key is in normal mode.
export const useLeaderInTerminal = async (
	page: Connection,
	dataDir: string,
) => {
	const screen = `(${TERMINAL_INPUT})?.closest("[data-focus-frame]")`;
	const normal = `document.activeElement === ${screen}`;
	const insert = `document.activeElement === ${TERMINAL_INPUT}`;
	await waitFor(page, insert);
	await keys(page, "escape");
	await waitFor(page, normal);
	await keys(page, "space");
	await waitFor(page, rowNamed("+git"));
	await keys(page, "escape");
	await waitFor(page, `!${MENU} && ${normal}`);
	await keys(page, "x", "i");
	await waitFor(page, insert);
	// `cat -v` writes the Escape it reads as ^[.
	const out = join(dataDir, "terminal-modes");
	await type(page, `cat -v > '${out}'`);
	await press(page, ENTER);
	// The shell makes the file as it starts cat; keys sent before are the
	// shell's.
	await poll("cat to start", async () =>
		(await readFile(out, "utf8")) === "" ? true : undefined,
	);
	await keys(page, "shift+escape");
	await waitFor(page, insert);
	await press(page, ENTER);
	await keys(page, "ctrl+d");
	await poll("the Escape sent to the program", async () =>
		(await readFile(out, "utf8")) === "^[\n" ? true : undefined,
	);
	await keys(page, "ctrl+k");
	await waitFor(page, `!(${normal}) && !(${insert})`);
	await keys(page, "ctrl+j");
	await waitFor(page, normal);
	await press(page, ENTER);
	await waitFor(page, insert);
};
