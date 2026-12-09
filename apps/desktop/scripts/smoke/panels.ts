// The dock grid and its panels.
import type { Connection } from "../cdp.ts";
import {
	clickElement,
	ENTER,
	OPEN_PALETTE,
	PALETTE,
	press,
	type,
	waitFor,
} from "./page.ts";

// The open worktree's dock; the docks of other worktrees stay, hidden.
export const DOCK = `[...document.querySelectorAll(".yaa-dock")].find((dock) => dock.offsetParent !== null)`;

// The palette opens the files panel again where the view closed it: above the
// git panel, in the left column.
export const checkPanelPlacement = async (page: Connection) => {
	// The git panel's header names the branch in place of a title.
	const git = `[...(${DOCK}).querySelectorAll('.dv-tab[data-tab-panel-id="git"] [title*="Tracks "], .dv-tab[data-tab-panel-id="git"] [title*="Not published"]')].find((item) => item.checkVisibility())`;
	const filesTab = `[...(${DOCK}).querySelectorAll(".dv-tab")].find((tab) => tab.textContent.trim() === "Files")`;
	const gitTab = `[...(${DOCK}).querySelectorAll(".dv-tab")].find((tab) => tab.dataset.tabPanelId === "git")`;
	// The default view has the files panel; closed, it opens again where it was.
	await clickElement(
		page,
		`(${DOCK}).querySelector('[aria-label="Close Files"]')`,
	);
	await waitFor(page, `!(${filesTab})`);
	await clickElement(page, git);
	await press(page, OPEN_PALETTE);
	await waitFor(page, PALETTE);
	await type(page, "Go to Files panel");
	await press(page, ENTER);
	await waitFor(page, filesTab);
	await waitFor(
		page,
		`(() => {
			const panel = (${filesTab}).closest(".dv-groupview").getBoundingClientRect();
			const below = (${gitTab}).closest(".dv-groupview").getBoundingClientRect();
			const grid = (${DOCK}).getBoundingClientRect();
			return Math.abs(panel.left - grid.left) < 1 &&
				Math.abs(panel.top - grid.top) < 1 &&
				Math.abs(panel.left - below.left) < 1 &&
				below.top >= panel.bottom - 1;
		})()`,
	);
};
