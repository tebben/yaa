// The command palette.
import { readFile } from "node:fs/promises";
import type { Connection } from "../cdp.ts";
import { keyToPaintMs } from "../measure.ts";
import { poll } from "./app.ts";
import {
	ENTER,
	ESCAPE,
	OPEN_PALETTE,
	PALETTE,
	press,
	type,
	waitFor,
} from "./page.ts";

export const paletteOpenMs = async (page: Connection): Promise<number> => {
	const ms = await keyToPaintMs(page, PALETTE, () => press(page, OPEN_PALETTE));
	await press(page, ESCAPE);
	await waitFor(page, `!${PALETTE}`);
	return ms;
};

export const runPluginCommand = async (page: Connection, logFile: string) => {
	await press(page, OPEN_PALETTE);
	await waitFor(page, PALETTE);
	await type(page, "Say hello");
	await press(page, ENTER);
	await waitFor(page, `!${PALETTE}`);
	await poll("the hello plugin's log line", async () =>
		(await readFile(logFile, "utf8")).includes("Hello from the hello plugin")
			? true
			: undefined,
	);
};
