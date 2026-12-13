import { mkdir, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { errorData, type LogRecord } from "@yaa/contracts/log";
import { app } from "electron";
import {
	autostartEntry,
	BACKGROUND_FLAG,
	LAUNCH_AGENT,
	launchAgent,
	loginProgram,
} from "../autostart.ts";

// Writes or removes the file the system's session reads at login.
const loginFile = async (path: string, text: string | undefined) => {
	if (text === undefined) {
		await rm(path, { force: true });
		return;
	}
	await mkdir(dirname(path), { recursive: true });
	await writeFile(path, text);
};

// Starts the app at login with the background flag, or stops doing so: an
// XDG autostart entry on Linux, a launch agent on macOS, Electron's login
// item on Windows (autostart.ts).
const applyLoginItem = async (on: boolean) => {
	const program = loginProgram(process.execPath, process.env);
	switch (process.platform) {
		case "linux":
			await loginFile(
				join(homedir(), ".config", "autostart", "yaa.desktop"),
				on ? autostartEntry("yaa", program) : undefined,
			);
			return;
		case "darwin":
			await loginFile(
				join(homedir(), "Library", "LaunchAgents", `${LAUNCH_AGENT}.plist`),
				on ? launchAgent(program) : undefined,
			);
			return;
		default:
			app.setLoginItemSettings({ openAtLogin: on, args: [BACKGROUND_FLAG] });
	}
};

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
	return (on: boolean) => {
		if (!packaged || on === current) return;
		current = on;
		applyLoginItem(on).catch((error: unknown) =>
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
