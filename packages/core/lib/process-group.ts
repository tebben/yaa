import { spawn } from "node:child_process";

// How long a stopped process gets to end before it is killed.
export const KILL_AFTER_MS = 5000;

// Signals a process that leads a group, as a child started with `detached`
// does, and everything it started that stayed in the group. Windows has
// neither groups nor signals to ask a console program to end: there the
// process and every one it started are ended at once.
export const signalGroup = (
	pid: number | undefined,
	signal: NodeJS.Signals,
) => {
	if (pid === undefined) return;
	if (process.platform === "win32") {
		const killing = spawn("taskkill", ["/pid", String(pid), "/t", "/f"], {
			stdio: "ignore",
			windowsHide: true,
		});
		// taskkill is part of Windows; its exit code says only whether the
		// process was still there, which, as with ESRCH below, is no failure.
		killing.on("error", () => undefined);
		return;
	}
	try {
		process.kill(-pid, signal);
	} catch (error) {
		// The group has ended already.
		if (!(error instanceof Error && "code" in error)) throw error;
		if (error.code !== "ESRCH") throw error;
	}
};
