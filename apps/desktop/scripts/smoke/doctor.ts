// The environment check that opens by itself at the first start
// (docs/spec/11-platform-services.md, First run and environment check).
import type { Connection } from "../cdp.ts";
import { ESCAPE, press, waitFor } from "./page.ts";

const DIALOG = `document.querySelector('dialog[aria-label="Welcome to yaa"]')`;

// Waits for the check to list git with its state, then closes it.
export const closeFirstRunCheck = async (page: Connection) => {
	await waitFor(page, DIALOG);
	await waitFor(
		page,
		`[...(${DIALOG})?.querySelectorAll("li") ?? []].some((row) => row.textContent.includes("git") && /Ready|Not installed/.test(row.textContent))`,
	);
	await press(page, ESCAPE);
	await waitFor(page, `${DIALOG} === null`);
};
