// Annotations: made in the editor, kept on their lines and sent to the chat.
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Connection } from "../cdp.ts";
import { FOOTER } from "./chat.ts";
import { CTRL, editorShows } from "./editor.ts";
import {
	CTRL_SHIFT,
	click,
	clickElement,
	ENTER,
	OPEN_PALETTE,
	PALETTE,
	press,
	type,
	waitFor,
} from "./page.ts";
import { DOCK } from "./panels.ts";

const ANNOTATION = `(${DOCK}).querySelector(".yaa-annotation")`;
const REVIEW = `(${DOCK}).querySelector('[aria-label="Review"]')`;

// The editor shows src/greeting.ts, and the worktree has a chat with the fake
// agent, which asks for a permission and a question when it is sent anything.
export const useAnnotations = async (page: Connection, repo: string) => {
	const file = join(repo, "src", "greeting.ts");
	const line = "export const hi = 3;\n";
	await waitFor(page, editorShows("hi"));
	await clickElement(
		page,
		`(${DOCK}).querySelector(".monaco-editor .view-line")`,
	);
	await press(page, {
		key: "A",
		code: "KeyA",
		keyCode: 65,
		modifiers: CTRL_SHIFT,
	});
	const comment = `(${DOCK}).querySelector('textarea[aria-label="Comment"]')`;
	await waitFor(page, `document.activeElement === ${comment}`);
	await type(page, "Greet four times");
	await press(page, { ...ENTER, modifiers: CTRL });
	await waitFor(
		page,
		`${ANNOTATION}?.textContent.includes("Greet four times")`,
	);

	await writeFile(file, "export const hi = 4;\n");
	await waitFor(page, `${ANNOTATION}?.textContent.includes("stale")`);
	await writeFile(file, `// Greetings.\n${line}`);
	await waitFor(
		page,
		`${ANNOTATION} && !${ANNOTATION}.textContent.includes("stale")`,
	);

	await press(page, OPEN_PALETTE);
	await waitFor(page, PALETTE);
	await type(page, "Send open annotations");
	await press(page, ENTER);
	await waitFor(
		page,
		`(${DOCK}).textContent.includes("Review comments on this worktree")`,
	);
	await waitFor(page, `${REVIEW}?.textContent.includes("greeting.ts:2 (new)")`);
	await waitFor(page, `${REVIEW}.textContent.includes("Sent")`);
	await click(page, "Allow");
	await click(page, "Skip all");
	await waitFor(page, `${FOOTER}.textContent.includes("Idle")`);
};
