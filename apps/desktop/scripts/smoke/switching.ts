// Switching worktrees while one streams.
import type { Connection } from "../cdp.ts";
import { frameGapsDuring, keyToPaintMs } from "../measure.ts";
import { ALT, CHAT, FOOTER } from "./chat.ts";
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
import { createWorktree, HEADER } from "./projects.ts";

// The second worktree and the main checkout, each known by its branch in the
// header and the end of its chat's last reply in its grid.
export const STREAMED = { branch: "2-stream", reply: "End of the stream." };
export const MAIN = { branch: "main", reply: "Nothing else reads it." };
export const NEXT_WORKTREE: Key = {
	key: "j",
	code: "KeyJ",
	keyCode: 74,
	modifiers: ALT,
};

// One window size for every timing, whatever the screen's.
export const atDesktopSize = async <T>(
	page: Connection,
	measure: () => Promise<T>,
): Promise<T> => {
	await page.send("Emulation.setDeviceMetricsOverride", {
		width: 1440,
		height: 900,
		deviceScaleFactor: 1,
		mobile: false,
	});
	const measured = await measure();
	await page.send("Emulation.clearDeviceMetricsOverride");
	return measured;
};

// Opens a second worktree, where the fake agent streams a long reply.
export const streamInWorktree = async (page: Connection): Promise<number[]> => {
	await createWorktree(page, "2 stream");
	await click(page, "Start Fake agent");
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
	await waitFor(page, `${FOOTER}.textContent.includes("Idle")`);
	return gaps;
};

// With two worktrees listed, the next one is the other one.
export const switchMs = (page: Connection, to: typeof MAIN) =>
	keyToPaintMs(
		page,
		`${HEADER}.textContent.includes("${to.branch}") && (${DOCK})?.textContent.includes("${to.reply}")`,
		() => press(page, NEXT_WORKTREE),
	);

// After a restart the chat is back with its transcript, and its next prompt
// starts the agent again and resumes the session.
export const resumeChat = async (page: Connection) => {
	await waitFor(
		page,
		`(${DOCK}).textContent.includes("The greeting now says")`,
	);
	await clickElement(page, CHAT);
	await type(page, "/mark");
	await waitFor(page, `(${DOCK}).querySelector('[role="option"]')`);
	await press(page, ENTER);
	await waitFor(page, `${CHAT}.value === "/markdown "`);
	await press(page, ENTER);
	await waitFor(page, `(${DOCK}).textContent.includes("Agent started again")`);
	await waitFor(page, `(${DOCK}).querySelector("pre code span[style]")`);
	await waitFor(page, `${FOOTER}.textContent.includes("Idle")`);
};
