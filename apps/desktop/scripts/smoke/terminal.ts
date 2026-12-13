// The terminal.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { type Connection, evaluate } from "../cdp.ts";
import { poll } from "./app.ts";
import { CTRL } from "./editor.ts";
import { clickElement, ENTER, type Key, press, type, waitFor } from "./page.ts";
import { DOCK } from "./panels.ts";

// Optional, as after a reload no dock is there for a moment.
export const TERMINAL_INPUT = `(${DOCK})?.querySelector(".xterm textarea")`;
export const NEW_TERMINAL = `(${DOCK}).querySelector('button[aria-label="New terminal"]')`;
export const terminalTabs = (count: number) =>
	`(${DOCK})?.querySelectorAll('[role="tablist"][aria-label="Terminals"] [role="tab"]').length === ${count}`;
export const CLOSE_WORD: Key = {
	key: "w",
	code: "KeyW",
	keyCode: 87,
	modifiers: CTRL,
};

const TYPINGS = 3;
const RETYPE_AFTER_MS = 5000;

// Types a command into the terminal and waits for what it writes to `file`.
export const runInTerminal = async (
	page: Connection,
	command: string,
	file: string,
	expected: string,
) => {
	await waitFor(page, TERMINAL_INPUT);
	await evaluate(page, `${TERMINAL_INPUT}.focus()`, z.undefined());
	const wrote = async () =>
		(await readFile(file, "utf8").catch(() => "")) === expected
			? true
			: undefined;
	const what = `${file} to read ${JSON.stringify(expected)}`;
	// Git's bash on Windows drops what is typed while it starts, which the
	// terminal's canvas does not let a step see, so a command that wrote
	// nothing is typed again. One that did run, and is only slow, fails at
	// its mkdir the second time and leaves its output as it was.
	for (let tries = 1; tries < TYPINGS; tries += 1) {
		await type(page, `${command} > '${file}'`);
		await press(page, ENTER);
		if (await poll(what, wrote, RETYPE_AFTER_MS).catch(() => false)) return;
	}
	await type(page, `${command} > '${file}'`);
	await press(page, ENTER);
	await poll(what, wrote);
};

// The terminal's shell runs in the worktree with its index, gets Ctrl W,
// which deletes a word, and is the same one after the page reloads.
export const useTerminal = async (page: Connection, dataDir: string) => {
	const out = (name: string) => join(dataDir, `terminal-${name}`);
	await runInTerminal(page, 'echo "$YAA_WORKTREE_INDEX"', out("index"), "0\n");
	await type(page, "echo kept dropped");
	await press(page, CLOSE_WORD);
	await type(page, `> '${out("word")}'`);
	await press(page, ENTER);
	await poll("the word Ctrl W deleted to be gone", async () =>
		(await readFile(out("word"), "utf8")) === "kept\n" ? true : undefined,
	);
	await runInTerminal(
		page,
		'mkdir inner && cd inner && export SMOKE=same && basename "$PWD"',
		out("cd"),
		"inner\n",
	);
	await evaluate(page, "void (globalThis.reloading = true)", z.undefined());
	await page.send("Page.reload");
	await poll("the reloaded page", async () =>
		(await evaluate(page, "!globalThis.reloading", z.boolean()))
			? true
			: undefined,
	);
	await runInTerminal(page, 'echo "$SMOKE"', out("same"), "same\n");
	await openSecondTerminal(page);
};

// Only Linux tells a shell's folder, which a terminal's tab shows and a
// restart opens it in again (docs/spec/07-editor-files-terminal.md).
export const FOLDER_KNOWN = process.platform === "linux";

// From a terminal that went into `inner`, opens a second one and goes back to
// the first.
export const openSecondTerminal = async (page: Connection) => {
	// Wait for the 500 ms cwd check to update the tab label before clicking + next to it.
	if (FOLDER_KNOWN) {
		await waitFor(
			page,
			`(${DOCK})?.querySelector('[role="tablist"][aria-label="Terminals"] [role="tab"]')?.textContent.includes("inner")`,
		);
	}
	await clickElement(page, NEW_TERMINAL);
	await waitFor(page, `${terminalTabs(2)} && ${TERMINAL_INPUT}`);
	const firstTab = `(${DOCK}).querySelectorAll('[role="tablist"][aria-label="Terminals"] [role="tab"]')[0]`;
	await clickElement(page, firstTab);
	await waitFor(
		page,
		`${firstTab}?.getAttribute("aria-selected") === "true" && document.activeElement === ${TERMINAL_INPUT}`,
	);
};
