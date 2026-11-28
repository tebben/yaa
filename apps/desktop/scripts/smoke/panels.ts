// The dock grid and the panel bar.
import type { Connection } from "../cdp.ts";
import { clickElement, waitFor } from "./page.ts";

// The open worktree's dock; the docks of other worktrees stay, hidden.
export const DOCK = `[...document.querySelectorAll(".yaa-dock")].find((dock) => dock.offsetParent !== null)`;

export const checkPanelBarPlacement = async (page: Connection) => {
	const git = `[...(${DOCK}).querySelectorAll(".dv-tab")].find((tab) => tab.textContent.trim() === "Git")`;
	const files = `document.querySelector('[aria-label="Panels"] button[aria-label="Files"]')`;
	const filesTab = `[...(${DOCK}).querySelectorAll(".dv-tab")].find((tab) => tab.textContent.trim() === "Files")`;
	await clickElement(page, git);
	await clickElement(page, files);
	await waitFor(page, filesTab);
	await waitFor(
		page,
		`(() => {
			const panel = (${filesTab}).closest(".dv-groupview").getBoundingClientRect();
			const grid = (${DOCK}).getBoundingClientRect();
			return Math.abs(panel.right - grid.right) < 1 &&
				Math.abs(panel.top - grid.top) < 1 &&
				Math.abs(panel.bottom - grid.bottom) < 1;
		})()`,
	);
};
