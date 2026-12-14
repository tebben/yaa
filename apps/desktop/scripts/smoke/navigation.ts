// Navigation history: stepping back and forward with Ctrl+O, Ctrl+I and mouse
// back/forward buttons, including while focus is in the editor, and through
// the pages of a plugin's section.
import { z } from "zod";
import { type Connection, evaluate } from "../cdp.ts";
import { keyOf } from "../key.ts";
import {
	click,
	clickElement,
	ESCAPE,
	OPEN_PALETTE,
	PALETTE,
	press,
	waitFor,
} from "./page.ts";
import { DOCK } from "./panels.ts";
import { HEADER } from "./projects.ts";
import { MAIN } from "./switching.ts";

const SETTINGS_SECTION = `document.querySelector('nav[aria-label="Sections"] button[aria-label="Settings"]')`;
const PROJECTS_SECTION = `document.querySelector('nav[aria-label="Sections"] button[aria-label="Projects"]')`;
const WORKFLOWS_SECTION = `document.querySelector('nav[aria-label="Sections"] button[aria-label="Workflows"]')`;
const workflowsRow = (label: string) =>
	`[...document.querySelectorAll('nav[aria-label="Workflows"] button')].find((button) => button.textContent.trim().startsWith(${JSON.stringify(label)}))`;
const heading = (title: string) =>
	`[...document.querySelectorAll("main h1")].some((h1) => h1.textContent.trim() === ${JSON.stringify(title)})`;
const SETTINGS_SCREEN = `document.querySelector('section[aria-label="Settings"]')`;
const settingsPage = (title: string) =>
	`${SETTINGS_SCREEN}?.querySelector("h1")?.textContent.trim() === ${JSON.stringify(title)}`;
const onMain = `${HEADER}.textContent.includes(${JSON.stringify(MAIN.branch)}) && Boolean(${DOCK})`;

const mouseHistory = async (page: Connection, button: "back" | "forward") => {
	await page.send("Input.dispatchMouseEvent", {
		type: "mouseMoved",
		x: 400,
		y: 300,
	});
	await page.send("Input.dispatchMouseEvent", {
		type: "mousePressed",
		x: 400,
		y: 300,
		button,
		clickCount: 1,
	});
	await page.send("Input.dispatchMouseEvent", {
		type: "mouseReleased",
		x: 400,
		y: 300,
		button,
		clickCount: 1,
	});
};

// Runs from the main checkout and leaves it there.
export const useNavigation = async (page: Connection) => {
	await waitFor(page, onMain);

	// Establish a known starting point on Appearance, then return to main so
	// earlier Settings visits do not sit between Appearance and main.
	await clickElement(page, SETTINGS_SECTION);
	await waitFor(page, SETTINGS_SCREEN);
	await click(page, "Appearance");
	await waitFor(page, settingsPage("Appearance"));
	await clickElement(page, PROJECTS_SECTION);
	await waitFor(page, onMain);

	// Visit: main -> Appearance -> Keyboard -> main.
	await clickElement(page, SETTINGS_SECTION);
	await waitFor(page, settingsPage("Appearance"));
	await click(page, "Keyboard");
	await waitFor(page, settingsPage("Keyboard"));
	await clickElement(page, PROJECTS_SECTION);
	await waitFor(page, onMain);

	// Step back across multiple destinations: main -> Keyboard -> Appearance -> main.
	await press(page, keyOf("ctrl+o"));
	await waitFor(page, settingsPage("Keyboard"));
	await press(page, keyOf("ctrl+o"));
	await waitFor(page, settingsPage("Appearance"));
	await mouseHistory(page, "back");
	await waitFor(page, onMain);

	// Step forward again: main -> Appearance -> Keyboard -> main.
	await mouseHistory(page, "forward");
	await waitFor(page, settingsPage("Appearance"));
	await press(page, keyOf("ctrl+i"));
	await waitFor(page, settingsPage("Keyboard"));
	await press(page, keyOf("ctrl+i"));
	await waitFor(page, onMain);

	// A plugin section's pages are steps too, and it shows the page it had
	// when stepped back into: main -> Inbox -> Runs -> Triggers.
	await clickElement(page, WORKFLOWS_SECTION);
	await waitFor(page, heading("Inbox"));
	await clickElement(page, workflowsRow("Runs"));
	await waitFor(page, heading("Runs"));
	await clickElement(page, workflowsRow("Triggers"));
	await waitFor(page, heading("Triggers"));
	await press(page, keyOf("ctrl+o"));
	await waitFor(page, heading("Runs"));
	await press(page, keyOf("ctrl+o"));
	await waitFor(page, heading("Inbox"));
	await press(page, keyOf("ctrl+o"));
	await waitFor(page, onMain);
	await press(page, keyOf("ctrl+i"));
	await waitFor(page, heading("Inbox"));
	await press(page, keyOf("ctrl+i"));
	await waitFor(page, heading("Runs"));
	await clickElement(page, PROJECTS_SECTION);
	await waitFor(page, onMain);

	// Ctrl+O and Ctrl+I pass through the editor by default.
	const editor = `(${DOCK}).querySelector(".cm-editor")`;
	await clickElement(page, editor);
	await waitFor(page, `document.activeElement?.closest(".cm-editor")`);
	await press(page, keyOf("ctrl+o"));
	await waitFor(page, heading("Runs"));
	await press(page, keyOf("ctrl+i"));
	await waitFor(page, onMain);

	// Mouse back/forward buttons do nothing while a layer is open.
	await press(page, OPEN_PALETTE);
	await waitFor(page, PALETTE);
	await mouseHistory(page, "back");
	await evaluate(
		page,
		`new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))))`,
		z.literal(true),
	);
	await waitFor(page, `${PALETTE} && (${onMain})`);
	await press(page, ESCAPE);
	await waitFor(page, `!${PALETTE}`);
};
