import { existsSync } from "node:fs";
import { join } from "node:path";
import { errorMessage } from "@yaa/contracts/errors";
import type { LogRecord } from "@yaa/contracts/log";
import type { UpdateState } from "@yaa/contracts/updates";
import type { AppUpdater } from "electron-updater";

type UpdaterOptions = {
	// False in dev mode, which never replaces itself.
	enabled: boolean;
	onState(state: UpdateState): void;
	log(record: LogRecord): void;
};

// An AppImage names itself in the environment; the deb and rpm leave their
// kind in the app's resources, as electron-updater reads it.
const replaceable = () =>
	process.env["APPIMAGE"] !== undefined ||
	existsSync(join(process.resourcesPath, "package-type"));

// Checks GitHub's releases, downloads a newer one and installs it
// (docs/decisions/0060-auto-update.md).
export const createUpdater = ({ enabled, onState, log }: UpdaterOptions) => {
	let state: UpdateState = {
		kind: enabled && replaceable() ? "idle" : "unavailable",
	};
	const report = (next: UpdateState) => {
		state = next;
		onState(next);
	};
	if (state.kind === "unavailable") {
		return {
			state: () => state,
			check: () => undefined,
			install: () => undefined,
		};
	}

	const write = (level: LogRecord["level"]) => (message: unknown) =>
		log({
			at: Date.now(),
			level,
			source: "main",
			message: `updater: ${String(message)}`,
		});
	let version = "";
	const prepare = (autoUpdater: AppUpdater) => {
		autoUpdater.logger = {
			info: write("info"),
			warn: write("warn"),
			error: write("error"),
			debug: write("debug"),
		};
		// A deb or rpm installs as root, which asks for a password: only when
		// the user asks to restart. An AppImage also installs when the app
		// quits.
		autoUpdater.autoInstallOnAppQuit = process.env["APPIMAGE"] !== undefined;
		autoUpdater.on("checking-for-update", () => report({ kind: "checking" }));
		autoUpdater.on("update-not-available", () => report({ kind: "current" }));
		autoUpdater.on("update-available", (info) => {
			version = info.version;
			report({ kind: "downloading", version, percent: 0 });
		});
		autoUpdater.on("download-progress", (progress) => {
			const percent = Math.floor(progress.percent);
			if (state.kind === "downloading" && state.percent === percent) return;
			report({ kind: "downloading", version, percent });
		});
		autoUpdater.on("update-downloaded", (info) => {
			report({ kind: "ready", version: info.version });
		});
		autoUpdater.on("error", (error) => {
			report({ kind: "failed", reason: errorMessage(error) });
		});
		return autoUpdater;
	};
	// Loaded only where the app can replace itself, and not before launch
	// has gone on.
	const updater = import("electron-updater").then(({ default: loaded }) =>
		prepare(loaded.autoUpdater),
	);
	updater.catch((error: unknown) =>
		report({ kind: "failed", reason: errorMessage(error) }),
	);

	return {
		state: () => state,
		check() {
			// The `error` event reports both failures; the promises would report
			// them a second time as unhandled.
			updater
				.then((autoUpdater) => autoUpdater.checkForUpdates())
				.then((result) => result?.downloadPromise)
				.catch(() => undefined);
		},
		install() {
			void updater.then((autoUpdater) =>
				autoUpdater.quitAndInstall(false, true),
			);
		},
	};
};
