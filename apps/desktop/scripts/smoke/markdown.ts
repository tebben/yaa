// The markdown read view.
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Connection } from "../cdp.ts";
import { CTRL, editorShows, editorTab, VIM_INSERT } from "./editor.ts";
import { fileRow } from "./files.ts";
import {
	buttonNamed,
	CTRL_SHIFT,
	clickElement,
	ENTER,
	ESCAPE,
	type Key,
	press,
	type,
	waitFor,
} from "./page.ts";
import { DOCK } from "./panels.ts";

export const useMarkdownPreview = async (page: Connection, repo: string) => {
	await page.send("Emulation.setDeviceMetricsOverride", {
		width: 1280,
		height: 900,
		deviceScaleFactor: 1,
		mobile: false,
	});
	await writeFile(
		join(repo, "preview.md"),
		"# Heading\n\n![pixel](pixel.png)\n\n![remote](https://example.invalid/a.png)\n\n```mermaid\ngraph TD\nA-->B\n```\n",
	);
	await writeFile(
		join(repo, "pixel.png"),
		Buffer.from(
			"iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/a9sAAAAASUVORK5CYII=",
			"base64",
		),
	);
	await clickElement(page, fileRow("preview.md"));
	await waitFor(page, editorShows("Heading"));
	await clickElement(page, fileRow("preview.md"));
	await press(page, ENTER);
	await waitFor(page, `document.activeElement?.closest(".monaco-editor")`);
	await press(page, VIM_INSERT);
	await type(page, "# Unsaved\n\n");
	await press(page, ESCAPE);
	const toggle: Key = {
		key: "V",
		code: "KeyV",
		keyCode: 86,
		modifiers: CTRL_SHIFT,
	};
	await press(page, toggle);
	await waitFor(
		page,
		`(${DOCK}).querySelector(".yaa-markdown h1")?.textContent === "Unsaved"`,
	);
	await waitFor(
		page,
		`(${DOCK}).querySelector('.yaa-markdown img[alt="pixel"]')?.naturalWidth > 0`,
	);
	await waitFor(
		page,
		`(${DOCK}).querySelector('.yaa-markdown img[alt="Mermaid diagram"]')?.naturalWidth > 0`,
	);
	await waitFor(page, buttonNamed("Load remote images"));
	await waitFor(
		page,
		`(${DOCK}).querySelector('.yaa-markdown img[alt="remote"]')?.getAttribute("src") === null`,
	);
	await press(page, {
		key: "o",
		code: "KeyO",
		keyCode: 79,
		modifiers: CTRL | 1,
	});
	await waitFor(
		page,
		`(${DOCK}).querySelector('[aria-label="Table of contents"]')?.textContent.includes("Unsaved")`,
	);
	await clickElement(page, editorTab("first.ts"));
	await waitFor(page, editorShows("first"));
	await clickElement(page, editorTab("preview.md"));
	await waitFor(
		page,
		`document.activeElement?.matches(".preview [data-nav-scroll]")`,
	);
	await press(page, toggle);
	await waitFor(page, `document.activeElement?.closest(".monaco-editor")`);
	await waitFor(page, editorShows("Unsaved"));
	await page.send("Emulation.clearDeviceMetricsOverride");
};
