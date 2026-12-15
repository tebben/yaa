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
	await waitFor(page, gap("6px"));
	await poll("the panel spacing in settings.json", async () =>
		(await readFile(settingsFile, "utf8")).includes('"appearance.panelGap": 6')
			? true
			: undefined,
	);
	await clickElement(
		page,
		`[...document.querySelectorAll('button[aria-label="Reset to default"]')].find((button) => !button.closest(".invisible"))`,
	);
	await waitFor(page, gap("4px"));
	await poll("the panel spacing reset in settings.json", async () =>
		(await readFile(settingsFile, "utf8")).includes("appearance.panelGap")
			? undefined
			: true,
	);
	await click(page, "Agents");
	await waitFor(
		page,
		`["Ready", "2 models"].every((text) => document.querySelector('fieldset[aria-label="Fake agent"]')?.textContent.includes(text))`,
	);
	await clickElement(
		page,
		`document.querySelector('fieldset[aria-label="Fake agent"] button[aria-expanded]')`,
	);
	await waitFor(
		page,
		`document.querySelector('fieldset[aria-label="Fake agent"]')?.textContent.includes("Default model")`,
	);
	await click(page, "Connectors");
	await waitFor(
		page,
		`document.querySelector('section[aria-label="Fake connector"]')?.textContent.includes("Connected")`,
	);
	await waitFor(
		page,
		`["GitHub", "GitLab", "Jira Cloud"].every((title) => document.querySelector(\`section[aria-label="\${title}"]\`) !== null)`,
	);
	await clickElement(
		page,
		`[...document.querySelectorAll('section[aria-label="Fake connector"] button')].find((button) => button.textContent?.trim() === "Sign out")`,
	);
	await waitFor(
		page,
		`document.querySelector('section[aria-label="Fake connector"]')?.textContent.includes("Signed out")`,
	);
	await clickElement(
		page,
		`[...document.querySelectorAll('section[aria-label="Fake connector"] button')].find((button) => button.textContent?.trim() === "Sign in")`,
	);
	await waitFor(
		page,
		`document.querySelector('section[aria-label="Fake connector"]')?.textContent.includes("Connected")`,
	);
	await clickElement(
		page,
		`document.querySelector('nav[aria-label="Sections"] button[aria-label="Projects"]')`,
	);
	await waitFor(page, `!(${PANEL_GAP}) && (${DOCK})`);
};
