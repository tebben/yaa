// Annotations: made in the editor, kept on their lines and sent to the chat.
import { execFileSync } from "node:child_process";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { type Connection, evaluate } from "../cdp.ts";
import { SETTLED } from "./chat.ts";
import { CTRL, editorShows, editorTab } from "./editor.ts";
import {
	CTRL_SHIFT,
	click,
	clickElement,
	ENTER,
	hover,
	OPEN_PALETTE,
	PALETTE,
	press,
	type,
	waitFor,
} from "./page.ts";
import { DOCK } from "./panels.ts";

// A committed file with a change, whose diff the annotations step annotates,
// made before the app starts.
export const addChangedFile = async (repo: string) => {
	const file = join(repo, "deleted-smoke.txt");
	await writeFile(file, "original text\n");
	const git = (...args: string[]) =>
		execFileSync("git", ["-C", repo, ...args], { stdio: "ignore" });
	git("add", "deleted-smoke.txt");
	git("commit", "--message=Annotated diff fixture");
	await writeFile(file, "restored");
};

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

	// Annotate a diff too, then send both open annotations to the active chat.
	const diffRow = `(${DOCK}).querySelector('[aria-label="Git changes"] [aria-label="Changes"] button[title="deleted-smoke.txt"]')`;
	await hover(page, `${diffRow}?.closest(".row")`);
	await clickElement(page, diffRow);
	await waitFor(
		page,
		`[...(${DOCK}).querySelectorAll(".monaco-diff-editor .modified .view-lines")].some((line) => line.textContent.includes("restored"))`,
	);
	await press(page, ENTER);
	await waitFor(
		page,
		`document.activeElement?.closest(".monaco-diff-editor .modified")`,
	);
	await press(page, {
		key: "A",
		code: "KeyA",
		keyCode: 65,
		modifiers: CTRL_SHIFT,
	});
	await waitFor(page, `document.activeElement === ${comment}`);
	await type(page, "Keep the original text");
	await press(page, { ...ENTER, modifiers: CTRL });
	await waitFor(
		page,
		`(${DOCK}).querySelector(".monaco-diff-editor .yaa-annotation")?.textContent.includes("Keep the original text")`,
	);

	await press(page, OPEN_PALETTE);
	await waitFor(page, PALETTE);
	await type(page, "Send the open findings and notes to fix");
	await press(page, ENTER);
	await waitFor(
		page,
		`(${DOCK}).textContent.includes("Review comments on this worktree") && (${DOCK}).textContent.includes("Greet four times") && (${DOCK}).textContent.includes("Keep the original text")`,
	);
	await waitFor(
		page,
		`${REVIEW}?.textContent.includes("greeting.ts") && ${REVIEW}?.textContent.includes("deleted-smoke.txt")`,
	);
	await waitFor(
		page,
		`[...${REVIEW}.querySelectorAll(".status")].filter((status) => status.textContent === "sent").length === 2`,
	);
	await click(page, "Allow");
	await click(page, "Skip all");
	await waitFor(page, SETTLED);

	// Leave src/greeting.ts active in the editor for the worktree switch check.
	await evaluate(
		page,
		`${editorTab("src/greeting.ts")}.click()`,
		z.undefined(),
	);
	await waitFor(page, editorShows("hi"));
};
