import { mkdir, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { errorData, type LogRecord } from "@yaa/contracts/log";
import { app } from "electron";
import { autostartEntry, BACKGROUND_FLAG, loginProgram } from "../autostart.ts";

// The login item that starts yaa's core without a window, as the settings
// say (docs/decisions/0018-core-transport-messageport.md). Only a packaged app writes
// one, so a development build never starts at login.
export const createLoginItem = ({
	packaged,
	log,
}: {
	packaged: boolean;
	log(record: LogRecord): void;
}) => {
	let current: boolean | undefined;
	const linuxEntry = join(homedir(), ".config", "autostart", "yaa.desktop");
	const apply = async (on: boolean) => {
		if (process.platform !== "linux") {
			app.setLoginItemSettings({ openAtLogin: on, args: [BACKGROUND_FLAG] });
			return;
		}
		if (!on) {
			await rm(linuxEntry, { force: true });
			return;
		}
		await mkdir(join(homedir(), ".config", "autostart"), { recursive: true });
		await writeFile(
			linuxEntry,
			autostartEntry("yaa", loginProgram(process.execPath, process.env)),
		);
	};
	return (on: boolean) => {
		if (!packaged || on === current) return;
		current = on;
		apply(on).catch((error: unknown) =>
			log({
				at: Date.now(),
				level: "warn",
				source: "main",
				message: "changing whether yaa starts at login failed",
				data: errorData(error),
			}),
		);
	};
};
