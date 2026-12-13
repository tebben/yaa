import { existsSync } from "node:fs";
import { join } from "node:path";
import { errorMessage } from "@yaa/contracts/errors";
import type { LogRecord } from "@yaa/contracts/log";
import type { UpdateState } from "@yaa/contracts/updates";
import { shell } from "electron";
import type { AppUpdater } from "electron-updater";

type UpdaterOptions = {
	// False in dev mode, which never replaces itself.
	enabled: boolean;
	onState(state: UpdateState): void;
	log(record: LogRecord): void;
};

// Where a release that the app cannot install itself is downloaded.
const RELEASES = "https://github.com/tebben/yaa/releases";

// How this build updates. An AppImage names itself in the environment; the
// deb and rpm leave their kind in the app's resources, as electron-updater
// reads it. A packaged macOS or Windows app has the release feed's address
// there. Windows installs a release itself; macOS lets only a signed app
// replace itself, so an unsigned one says a release is out and opens its
// page.
const updateMode = (): "install" | "announce" | undefined => {
	switch (process.platform) {
		case "linux":
			return process.env["APPIMAGE"] !== undefined ||
				existsSync(join(process.resourcesPath, "package-type"))
				? "install"
				: undefined;
		case "win32":
			return existsSync(join(process.resourcesPath, "app-update.yml"))
				? "install"
				: undefined;
		case "darwin":
			return existsSync(join(process.resourcesPath, "app-update.yml"))
				? "announce"
				: undefined;
		default:
			return undefined;
	}
};

// Checks GitHub's releases, downloads a newer one and installs it, or says
// it is out where the app cannot (docs/decisions/0060-auto-update.md).
export const createUpdater = ({ enabled, onState, log }: UpdaterOptions) => {
	const mode = enabled ? updateMode() : undefined;
	let state: UpdateState = {
		kind: mode === undefined ? "unavailable" : "idle",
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
		// the user asks to restart. An AppImage and a Windows install also
		// update when the app quits.
		autoUpdater.autoInstallOnAppQuit =
			process.env["APPIMAGE"] !== undefined || process.platform === "win32";
		autoUpdater.autoDownload = mode === "install";
		autoUpdater.on("checking-for-update", () => report({ kind: "checking" }));
		autoUpdater.on("update-not-available", () => report({ kind: "current" }));
		autoUpdater.on("update-available", (info) => {
			version = info.version;
			report(
				mode === "install"
					? { kind: "downloading", version, percent: 0 }
					: { kind: "available", version },
			);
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
			if (state.kind === "available") {
				void shell.openExternal(`${RELEASES}/tag/v${state.version}`);
				return;
			}
			void updater.then((autoUpdater) =>
				autoUpdater.quitAndInstall(false, true),
			);
		},
	};
};
