// The settings screen.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { Connection } from "../cdp.ts";
import { poll } from "./app.ts";
import { click, clickElement, waitFor } from "./page.ts";
import { DOCK } from "./panels.ts";

export const PANEL_GAP = `document.querySelector('input[aria-label="Panel spacing"]')`;

// The settings screen: a change applies to the page and lands in
// settings.json, a reset takes it out again, and the Agents page shows the
// fake agent's models.
export const useSettings = async (page: Connection, dataDir: string) => {
	const settingsFile = join(dataDir, "settings.json");
	const gap = (value: string) =>
		`getComputedStyle(document.documentElement).getPropertyValue("--spacing-panel-gap") === "${value}"`;
	await clickElement(
		page,
		`document.querySelector('button[aria-label="Settings"]')`,
	);
	await clickElement(
		page,
		`(${PANEL_GAP}).closest("label").nextElementSibling`,
	);
	await waitFor(page, gap("10px"));
	await poll("the panel spacing in settings.json", async () =>
		(await readFile(settingsFile, "utf8")).includes('"appearance.panelGap": 10')
			? true
			: undefined,
	);
	await clickElement(
		page,
		`[...document.querySelectorAll('button[aria-label="Reset to default"]')].find((button) => !button.closest(".invisible"))`,
	);
	await waitFor(page, gap("8px"));
	await poll("the panel spacing reset in settings.json", async () =>
		(await readFile(settingsFile, "utf8")).includes("appearance.panelGap")
			? undefined
			: true,
	);
	await click(page, "Agents");
	await waitFor(
		page,
		`document.querySelector('section[aria-label="Fake agent"]')?.textContent.includes("Fake Small")`,
	);
	await clickElement(
		page,
		`[...document.querySelectorAll("button")].find((button) => button.textContent.trim() === "Back to app")`,
	);
	await waitFor(page, `!(${PANEL_GAP}) && (${DOCK})`);
};
