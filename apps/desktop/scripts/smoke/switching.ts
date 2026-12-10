// Switching worktrees while one streams.
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { type Connection, evaluate } from "../cdp.ts";
import { keyOf } from "../key.ts";
import { frameGapsDuring, keyToPaintMs } from "../measure.ts";
import { ALT, CHAT, SETTLED, startAgent } from "./chat.ts";
import { editorShows, editorTab, QUICK_OPEN } from "./editor.ts";
import {
	clickElement,
	ENTER,
	hover,
	type Key,
	press,
	type,
	waitFor,
} from "./page.ts";
import { DOCK } from "./panels.ts";
import { createWorktree, HEADER } from "./projects.ts";
import { NEW_TERMINAL, TERMINAL_INPUT, terminalTabs } from "./terminal.ts";

// The second worktree and the main checkout, each known by its branch in the
// header, the end of its chat's last reply, and its active editor tab.
export const STREAMED = {
	branch: "2-stream",
	reply: "End of the stream.",
	editor: "streamTwo",
};
export const MAIN = {
	branch: "main",
	reply: "The greeting now says",
	editor: "hi",
};
export const NEXT_WORKTREE: Key = {
	key: "j",
	code: "KeyJ",
	keyCode: 74,
	modifiers: ALT,
};

// Waits for the viewport to reach `width` x `height` and for three frames
// so dockview's ResizeObserver -> requestAnimationFrame layout and child
// panels finish settling before clicking or measuring.
const waitForViewport = async (
	page: Connection,
	width: number,
	height: number,
) => {
	await waitFor(
		page,
		`window.innerWidth === ${width} && window.innerHeight === ${height}`,
	);
	await evaluate(
		page,
		`new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true)))))`,
		z.literal(true),
	);
};

// One window size for every timing, whatever the screen's.
export const atDesktopSize = async <T>(
	page: Connection,
	measure: () => Promise<T>,
): Promise<T> => {
	const before = await evaluate(
		page,
		`({ width: window.innerWidth, height: window.innerHeight })`,
		z.object({ width: z.number(), height: z.number() }),
	);
	await page.send("Emulation.setDeviceMetricsOverride", {
		width: 1440,
		height: 900,
		deviceScaleFactor: 1,
		mobile: false,
	});
	await waitForViewport(page, 1440, 900);
	try {
		return await measure();
	} finally {
		await page.send("Emulation.clearDeviceMetricsOverride");
		await waitForViewport(page, before.width, before.height);
	}
};

// Opens a second worktree, where the fake agent streams a long reply.
export const streamInWorktree = async (page: Connection): Promise<number[]> => {
	await createWorktree(page, "2-stream");
	await startAgent(page, "Fake agent");
	await waitFor(page, `document.activeElement === ${CHAT}`);
	await type(page, "/str");
	await waitFor(page, `(${DOCK}).querySelector('[role="option"]')`);
	await press(page, ENTER);
	await waitFor(page, `${CHAT}.value === "/stream "`);
	const gaps = await atDesktopSize(page, () =>
		frameGapsDuring(
			page,
			{
				started: `(${DOCK}).textContent.includes("Section 1")`,
				ended: `(${DOCK}).textContent.includes("${STREAMED.reply}")`,
			},
			() => press(page, ENTER),
		),
	);
	await waitFor(page, SETTLED);
	return gaps;
};

// Opens two kept file tabs, an unstaged diff tab, and two shell terminals in
// the second worktree so switching measures full grids on both sides.
export const openWorktreeTabsAndTerminals = async (
	page: Connection,
	worktreeDir: string,
) => {
	await writeFile(
		join(worktreeDir, "stream-one.ts"),
		"export const streamOne = 1;\n",
	);
	await writeFile(
		join(worktreeDir, "stream-two.ts"),
		"export const streamTwo = 2;\n",
	);
	await writeFile(join(worktreeDir, "git-smoke.txt"), "stream diff line\n");

	const diffRow = `(${DOCK}).querySelector('[aria-label="Git changes"] [aria-label="Changes"] button[title="git-smoke.txt"]')`;
	await hover(page, `${diffRow}?.closest(".row")`);
	await clickElement(page, diffRow);
	await waitFor(
		page,
		`[...(${DOCK}).querySelectorAll(".monaco-diff-editor .modified .view-lines")].some((line) => /stream\\s+diff/.test(line.textContent))`,
	);
	// A second activation of the open diff tab keeps it so quick open does not replace it.
	await press(page, ENTER);
	await waitFor(
		page,
		`document.activeElement?.closest(".monaco-diff-editor .modified") && !${editorTab("git-smoke.txt")}?.closest(".italic")`,
	);

	await press(page, QUICK_OPEN);
	await waitFor(
		page,
		`document.activeElement === document.querySelector('[role="dialog"][aria-label="Go to file"] input')`,
	);
	await type(page, "stream-one");
	await waitFor(
		page,
		`document.querySelector('[role="option"]')?.textContent.includes("stream-one.ts")`,
	);
	await press(page, ENTER);
	await waitFor(
		page,
		`${editorTab("stream-one.ts")} && ${editorShows("streamOne")} && document.activeElement?.closest(".monaco-editor")`,
	);
	await press(page, keyOf("space"));
	await press(page, keyOf("b"));
	await press(page, keyOf("k"));
	await waitFor(page, `!${editorTab("stream-one.ts")}?.closest(".italic")`);

	await press(page, QUICK_OPEN);
	await waitFor(
		page,
		`document.activeElement === document.querySelector('[role="dialog"][aria-label="Go to file"] input')`,
	);
	await type(page, "stream-two");
	await waitFor(
		page,
		`document.querySelector('[role="option"]')?.textContent.includes("stream-two.ts")`,
	);
	await press(page, ENTER);
	await waitFor(
		page,
		`${editorTab("stream-two.ts")} && ${editorShows("streamTwo")}`,
	);
	await waitFor(page, editorTab("git-smoke.txt"));

	await waitFor(
		page,
		`(${DOCK})?.querySelectorAll('[role="tablist"][aria-label="Terminals"] [role="tab"]').length >= 1 && [...(${DOCK}).querySelectorAll('[role="tablist"][aria-label="Terminals"] [role="tab"]')].every((tab) => tab.textContent.trim() !== "setup")`,
	);
	const tabCount = () =>
		evaluate(
			page,
			`(${DOCK}).querySelectorAll('[role="tablist"][aria-label="Terminals"] [role="tab"]').length`,
			z.number(),
		);
	while ((await tabCount()) < 2) {
		const before = await tabCount();
		await clickElement(page, NEW_TERMINAL);
		await waitFor(page, `${terminalTabs(before + 1)} && ${TERMINAL_INPUT}`);
	}
	await waitFor(
		page,
		`${terminalTabs(2)} && (${DOCK}).querySelector(".xterm")`,
	);
};

// With two worktrees listed, the next one is the other one.
export const switchMs = (page: Connection, to: typeof MAIN) =>
	keyToPaintMs(
		page,
		`${HEADER}.textContent.includes(${JSON.stringify(to.branch)}) && (${DOCK})?.textContent.includes(${JSON.stringify(to.reply)}) && Boolean(${editorShows(to.editor)}) && Boolean((${DOCK})?.querySelector(".xterm"))`,
		() => press(page, NEXT_WORKTREE),
	);

const SWITCH_WORKTREE: Key = {
	key: "w",
	code: "KeyW",
	keyCode: 87,
	modifiers: ALT,
};
// The worktree switcher opens on Alt W, pinning the active worktree at 1 and
// focusing row 2: with two worktrees, Enter opens the other one.
export const switchWithSwitcher = async (page: Connection, to: typeof MAIN) => {
	await press(page, SWITCH_WORKTREE);
	await waitFor(
		page,
		`document.querySelector('[aria-label="Switch worktree"]')`,
	);
	await press(page, ENTER);
	await waitFor(
		page,
		`!document.querySelector('[aria-label="Switch worktree"]') && ${HEADER}.textContent.includes(${JSON.stringify(to.branch)})`,
	);
	// Focus moves into the grid on screen, not to the page.
	await waitFor(page, `(${DOCK}).contains(document.activeElement)`);
};

// After a restart the chat is back with its transcript, and its next prompt
// starts the agent again and resumes the session.
export const resumeChat = async (page: Connection) => {
	await waitFor(
		page,
		`(${DOCK}).textContent.includes("The greeting now says")`,
	);
	await clickElement(page, CHAT);
	await waitFor(page, `document.activeElement === ${CHAT}`);
	await type(page, "/mark");
	await waitFor(page, `(${DOCK}).querySelector('[role="option"]')`);
	await press(page, ENTER);
	await waitFor(page, `${CHAT}.value === "/markdown "`);
	await press(page, ENTER);
	await waitFor(page, `(${DOCK}).textContent.includes("Agent started again")`);
	await waitFor(page, `(${DOCK}).querySelector("pre code span[style]")`);
	await waitFor(page, SETTLED);
};
