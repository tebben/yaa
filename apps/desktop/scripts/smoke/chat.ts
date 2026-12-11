// The chat and the worktree's state.
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { type Connection, evaluate } from "../cdp.ts";
import { editorShows } from "./editor.ts";
import {
	click,
	clickElement,
	ENTER,
	type Key,
	press,
	type,
	waitFor,
} from "./page.ts";
import { DOCK } from "./panels.ts";
import { menuButton } from "./projects.ts";

export const FOOTER = `document.querySelector("footer")`;
// Nothing runs and nothing waits for an answer. A reply nobody looked at is
// unread, which depends on whether the window the smoke test runs in is in
// front, so it counts as settled too.
export const SETTLED = `/Idle|Unread reply/.test(${FOOTER}.textContent)`;
export const ALT = 1;
export const NEXT_ATTENTION: Key = {
	key: "a",
	code: "KeyA",
	keyCode: 65,
	modifiers: ALT,
};

export const CHAT = `(${DOCK}).querySelector('[aria-label="Prompt"]')`;
// The prompt's text: the editor's lines, an empty one holding a line break.
export const CHAT_TEXT = `[...${CHAT}.querySelectorAll(".cm-line")].map((line) => line.textContent).join("\\n")`;

// Waits for a provider row in the new-chat picker to become ready and clicks it.
export const startAgent = async (page: Connection, name: string) => {
	const row = `[...(${DOCK}).querySelectorAll('button[data-provider][data-state="ready"]')].find((button) => button.textContent.includes(${JSON.stringify(name)}))`;
	await waitFor(page, row);
	await evaluate(page, `${row}.click()`, z.undefined());
};

// The edit turn asks for a permission and a question; answering both lets
// it end. While it waits, the worktree needs attention, and a key leads back
// to it from the project's overview.
export const playFakeTurn = async (page: Connection) => {
	await startAgent(page, "Fake agent");
	await waitFor(page, `document.activeElement === ${CHAT}`);
	await press(page, { ...ENTER, modifiers: 8 });
	await press(page, { ...ENTER, modifiers: 8 });
	await press(page, ENTER);
	await waitFor(page, `${CHAT_TEXT} === "\\n\\n"`);
	await type(page, "Make the greeting friendlier");
	await press(page, ENTER);
	await waitFor(page, `${FOOTER}.textContent.includes("Needs attention")`);
	await clickElement(page, menuButton("repo"));
	await waitFor(page, `!${FOOTER}.textContent.includes("Needs attention")`);
	await press(page, NEXT_ATTENTION);
	await waitFor(page, `${FOOTER}.textContent.includes("Needs attention")`);
	await click(page, "Allow");
	await click(page, "Skip all");
	await waitFor(
		page,
		`(${DOCK}).textContent.includes("The greeting now says")`,
	);
	await waitFor(page, SETTLED);
	// The turn's usage is recorded and shows in the footer, every token
	// counted, cache included.
	await waitFor(page, `${FOOTER}.textContent.includes("14.3K tokens")`);
};

// A slash command is picked by keys; its reply's code is highlighted, and a
// file it names opens in the editor.
export const readMarkdownTurn = async (page: Connection, repo: string) => {
	await mkdir(join(repo, "src"), { recursive: true });
	await writeFile(join(repo, "src", "greeting.ts"), "export const hi = 3;\n");
	await clickElement(page, CHAT);
	await waitFor(page, `document.activeElement === ${CHAT}`);
	await type(page, "/mark");
	await waitFor(page, `(${DOCK}).querySelector('[role="option"]')`);
	await press(page, ENTER);
	await waitFor(page, `${CHAT_TEXT} === "/markdown "`);
	// A quick return must not leave the command context in the other panel.
	await evaluate(
		page,
		`(() => {
			document.querySelector('textarea[aria-label="Commit message"]').focus();
			${CHAT}.focus();
		})()`,
		z.undefined(),
	);
	await press(page, { ...ENTER, modifiers: 8 });
	await press(page, { ...ENTER, modifiers: 8 });
	await waitFor(page, `${CHAT_TEXT} === "/markdown \\n\\n"`);
	await press(page, ENTER);
	await waitFor(page, `${CHAT_TEXT} === ""`);
	await waitFor(page, `(${DOCK}).querySelector("pre code span[style]")`);
	await waitFor(page, SETTLED);
	await waitFor(
		page,
		`[...(${DOCK}).querySelectorAll(".code-block")].length === 2 &&
			[...(${DOCK}).querySelectorAll(".code-block")].every((block) =>
				block.scrollWidth <= block.clientWidth &&
				block.querySelector(".number") !== null
			)`,
	);
	await evaluate(
		page,
		`(${DOCK}).querySelector('.code-block button[aria-label="Copy code"]').focus()`,
		z.undefined(),
	);
	await press(page, ENTER);
	await waitFor(
		page,
		`(${DOCK}).querySelector('.code-block button[aria-label="Copied"]')`,
	);
	await evaluate(
		page,
		`(${DOCK}).querySelector('button[aria-label^="Scroll to bottom"]')?.click()`,
		z.undefined(),
	);
	await waitFor(
		page,
		`!(${DOCK}).querySelector('button[aria-label^="Scroll to bottom"]')`,
	);
	// A link that wraps over two lines has no centre to point at.
	const path = `(${DOCK}).querySelector('a[href="src/greeting.ts"]')`;
	await waitFor(page, path);
	await evaluate(page, `${path}.click()`, z.undefined());
	await waitFor(page, editorShows("hi"));
};
