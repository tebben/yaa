// A worktree's views: making one, adding panels to it, keeping panels as they
// are between views, and deleting and restoring a view.
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { type Connection, evaluate } from "../cdp.ts";
import { keyOf } from "../key.ts";
import {
	buttonNamed,
	click,
	clickElement,
	ENTER,
	ESCAPE,
	OPEN_PALETTE,
	PALETTE,
	press,
	type,
	waitFor,
} from "./page.ts";
import { DOCK } from "./panels.ts";

const VIEWS = `document.querySelector('nav[aria-label="Views"]')`;
const view = (name: string) =>
	`${VIEWS}.querySelector('button[aria-label="${name}"]')`;
const shows = (name: string) =>
	`${view(name)}?.getAttribute("aria-current") === "true"`;
// The editor's text, wherever its panel is.
const EDITOR = `(${DOCK}).querySelector('.cm-editor')`;
const heading = (text: string) =>
	`[...document.querySelectorAll("h2")].some((h) => h.offsetParent !== null && h.textContent.trim() === "${text}")`;

const step = (label: string) =>
	`document.querySelector('[role="dialog"][aria-label="${label}"]')`;

const TERMINAL_SIZE = `(() => {
	const screen = (${DOCK}).querySelector(".xterm-screen");
	return screen.clientWidth + "x" + screen.clientHeight;
})()`;

// The groups on screen, with their tabs and sizes, for a failure to tell.
const LAYOUT = `[...(${DOCK}).querySelectorAll(".dv-groupview")].filter((group) => group.offsetParent !== null).map((group) => {
	const { width, height } = group.getBoundingClientRect();
	const tabs = [...group.querySelectorAll(".dv-tab")].map((tab) => tab.textContent.trim()).join(", ");
	return tabs + " " + Math.round(width) + "x" + Math.round(height);
}).join("; ")`;

const shot = async (page: Connection, name: string) => {
	const folder = process.env["YAA_SHOTS"];
	if (folder === undefined) return;
	const { data } = z
		.object({ data: z.string() })
		.parse(await page.send("Page.captureScreenshot", { format: "png" }));
	await writeFile(join(folder, `${name}.png`), Buffer.from(data, "base64"));
};

const run = async (page: Connection, command: string) => {
	await press(page, OPEN_PALETTE);
	await waitFor(page, PALETTE);
	await type(page, command);
	await press(page, ENTER);
};

// Runs from the Code view with the editor open, and leaves it as it was.
export const useViews = async (page: Connection) => {
	await waitFor(page, `${shows("Code")} && ${EDITOR}`);
	await shot(page, "1-code");
	// The terminal's size, which a view without it must leave alone.
	const size = await evaluate(page, TERMINAL_SIZE, z.string());
	const layout = await evaluate(page, LAYOUT, z.string());
	// Marks the editor's element, to know it again.
	await evaluate(page, `void (${EDITOR}.yaaMark = "kept")`, z.undefined());

	await run(page, "New view");
	await waitFor(page, step("New view"));
	await type(page, "Scratch");
	await press(page, ENTER);
	await waitFor(page, `${shows("Scratch")} && ${heading("Set up Scratch")}`);
	await shot(page, "2-empty");

	await click(page, "Add panel");
	await waitFor(page, step("Add panel"));
	await type(page, "Editor");
	await press(page, ENTER);
	await waitFor(page, `!${step("Add panel")} && ${EDITOR}?.yaaMark === "kept"`);

	await press(page, keyOf("alt+shift+l"));
	await waitFor(
		page,
		`${step("Add panel")} && document.querySelector(".yaa-ghost")`,
	);
	await type(page, "Files");
	await waitFor(
		page,
		`document.querySelector(".yaa-ghost")?.textContent === "Files"`,
	);
	await shot(page, "3-split");
	await press(page, ENTER);
	await waitFor(
		page,
		`!document.querySelector(".yaa-ghost") && (${DOCK}).querySelector('[aria-label="Files"]')`,
	);
	await shot(page, "4-two-panels");

	// A panel this view has not takes the app to the view that has it.
	await run(page, "Go to Git panel");
	await waitFor(page, shows("Code"));
	await waitFor(page, `${EDITOR}?.yaaMark === "kept"`);
	await press(page, keyOf("alt+0"));
	await waitFor(page, shows("Scratch"));
	await press(page, keyOf("alt+1"));
	await waitFor(page, shows("Code"));
	await waitFor(page, `(${TERMINAL_SIZE}) === "${size}"`).catch(
		async (error: unknown) => {
			const now = await evaluate(page, TERMINAL_SIZE, z.string());
			const nowLaid = await evaluate(page, LAYOUT, z.string());
			throw new Error(
				`${String(error)}\nThe terminal is ${now} now, in ${nowLaid}; it was in ${layout}`,
			);
		},
	);
	await shot(page, "5-code-again");

	await clickElement(page, view("Scratch"));
	await waitFor(page, shows("Scratch"));
	await evaluate(
		page,
		`void ${view("Scratch")}.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: ${view("Scratch")}.getBoundingClientRect().left, clientY: 20 }))`,
		z.undefined(),
	);
	const menu = `document.querySelector('[role="menu"]')`;
	await waitFor(page, menu);
	await shot(page, "6-menu");
	await press(page, ESCAPE);
	await waitFor(page, `!${menu}`);

	await run(page, "Delete view");
	await waitFor(page, `${shows("Code")} && !${view("Scratch")}`);
	await waitFor(page, buttonNamed("Undo"));
	await shot(page, "7-deleted");
	await click(page, "Undo");
	await waitFor(page, shows("Scratch"));
	await run(page, "Delete view");
	await waitFor(page, `${shows("Code")} && !${view("Scratch")}`);
};
