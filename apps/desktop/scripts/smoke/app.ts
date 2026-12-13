// Starts and quits the app under test: the build in dist, or the packaged
// app whose program is the smoke test's argument.
import { type ChildProcess, execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { mkdir, readFile, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { appOrigin } from "@yaa/contracts/app-urls";
import { z } from "zod";
import { outDir } from "../bundle.ts";
import { type Connection, connect, evaluate } from "../cdp.ts";
import { program } from "./options.ts";

export const STEP_TIMEOUT_MS = 15_000;
// Longer than a step, whose own deadline runs in the page.
export const COMMAND_TIMEOUT_MS = 20_000;

export type App = {
	child: ChildProcess;
	page: Connection;
	browser: Connection;
	launchMs: number;
};

export const target = z.object({
	type: z.string(),
	url: z.string(),
	webSocketDebuggerUrl: z.string(),
});

// Polls until `find` returns a value; the window and its DevTools endpoint
// take a moment to appear.
export const poll = async <T>(
	what: string,
	find: () => Promise<T | undefined>,
	timeoutMs = STEP_TIMEOUT_MS,
): Promise<T> => {
	const end = Date.now() + timeoutMs;
	while (Date.now() < end) {
		const found = await find().catch(() => undefined);
		if (found !== undefined) return found;
		await delay(50);
	}
	throw new Error(`Timed out waiting for ${what}`);
};

// Chromium writes the port it picked, and the browser's path, here.
export const devToolsEndpoint = async (dataDir: string) => {
	const [port, path] = (
		await readFile(join(dataDir, "DevToolsActivePort"), "utf8")
	).split("\n");
	return port && path ? { port, path } : undefined;
};

// The app that is running, stopped if a step fails.
export let running: ChildProcess | undefined;

// This package's own Electron, whatever the PATH holds.
const electron = z.string().parse(createRequire(import.meta.url)("electron"));
const [command, ...appArgs] =
	program === undefined
		? [electron, join(outDir, "main.js")]
		: [resolve(program)];

// Variables that a parent yaa session or a Node tool sets, which would change
// what the app loads.
const inherited = (name: string) =>
	!name.startsWith("YAA_") && name !== "NODE_PATH" && name !== "NODE_ENV";

// The app runs as on a fresh machine, the same here as in CI: a home folder
// of its own, bash without the user's configuration, and a PATH without the
// user's own programs, such as their agents' CLIs. Windows keeps its PATH,
// where git is, finds the home folder by USERPROFILE, and has terminals run
// Git for Windows' bash, which the terminal steps type for.
const cleanEnvironment = (dataDir: string): NodeJS.ProcessEnv => ({
	...Object.fromEntries(
		Object.entries(process.env).filter(([name]) => inherited(name)),
	),
	HOME: join(dataDir, "home"),
	...(process.platform === "win32"
		? { USERPROFILE: join(dataDir, "home"), SHELL: gitBash() }
		: {
				// The X server's cookie, which X clients look for in the home folder.
				XAUTHORITY: process.env["XAUTHORITY"] ?? join(homedir(), ".Xauthority"),
				SHELL: "/bin/bash",
				PATH: "/usr/local/bin:/usr/bin:/bin",
			}),
	YAA_DEV: "1",
	// The dev-only plugins the tests use, which a package does not ship.
	YAA_DEV_PLUGINS_DIR: join(outDir, "dev-plugins"),
	// The fake agent's turns wait a tenth of their scripted time, apart from
	// the streamed reply whose frames are measured.
	YAA_FAKE_AGENT_DELAY_SCALE: "0.1",
	// Where it is installed, it asks about every new AppImage first.
	APPIMAGELAUNCHER_DISABLE: "1",
});

// Git for Windows' bash: in its installation's bin folder, three up from
// where git keeps its own programs.
const gitBash = () =>
	join(
		execFileSync("git", ["--exec-path"], { encoding: "utf8" }).trim(),
		"..",
		"..",
		"..",
		"bin",
		"bash.exe",
	);

export const launch = async (dataDir: string): Promise<App> => {
	await rm(join(dataDir, "DevToolsActivePort"), { force: true });
	await mkdir(join(dataDir, "home"), { recursive: true });
	const launchedAt = Date.now();
	const child = spawn(
		command,
		[
			...appArgs,
			`--user-data-dir=${dataDir}`,
			"--remote-debugging-port=0",
			// Scenarios run side by side, so windows cover each other, and
			// Windows stops drawing a covered one, which no frame then reaches.
			"--disable-features=CalculateNativeWinOcclusion",
		],
		// Dev mode echoes every log line; the log file is printed on failure.
		{
			stdio: ["ignore", "ignore", "inherit"],
			env: cleanEnvironment(dataDir),
		},
	);
	running = child;
	const { port, path } = await poll("the DevTools port", () =>
		devToolsEndpoint(dataDir),
	);
	const browser = await connect(
		`ws://127.0.0.1:${port}${path}`,
		COMMAND_TIMEOUT_MS,
	);
	const pageUrl = await poll("the window", async () => {
		const response = await fetch(`http://127.0.0.1:${port}/json/list`, {
			signal: AbortSignal.timeout(COMMAND_TIMEOUT_MS),
		});
		const targets = z.array(target).parse(await response.json());
		// The window shows about:blank until it navigates to the app, which
		// would destroy anything evaluated before.
		return targets.find(
			({ type, url }) => type === "page" && url.startsWith(appOrigin),
		)?.webSocketDebuggerUrl;
	});
	const page = await connect(pageUrl, COMMAND_TIMEOUT_MS);
	// Scenarios run side by side on one screen, where only one window has the
	// system's focus; each page behaves as the focused one.
	await page.send("Emulation.setFocusEmulationEnabled", { enabled: true });
	// One size for every step and timing, whatever the screen's: the
	// window's own (lib/window.ts), which a smaller screen, such as the
	// 1024x768 one of CI's Windows runner, would shrink.
	await page.send("Emulation.setDeviceMetricsOverride", {
		width: 1440,
		height: 900,
		deviceScaleFactor: 1,
		mobile: false,
	});
	// The mark App sets once the dock is on screen, in epoch milliseconds.
	// Polled from here: the mark keeps its time, and the page's first
	// document may still be replaced by the app's.
	const interactiveAt = await poll("the dock", () =>
		evaluate(
			page,
			`(() => {
				const [mark] = performance.getEntriesByName("yaa:interactive");
				return mark && performance.timeOrigin + mark.startTime;
			})()`,
			z.number().optional(),
		),
	);
	return { child, page, browser, launchMs: interactiveAt - launchedAt };
};

// The app's processes that are left, by their command lines.
const appProcesses = () => {
	try {
		return process.platform === "win32"
			? execFileSync(
					"powershell",
					[
						"-NoProfile",
						"-Command",
						"Get-CimInstance Win32_Process | Where-Object { $_.Name -like 'yaa*' } | Format-List ProcessId,ParentProcessId,CommandLine",
					],
					{ encoding: "utf8" },
				)
			: execFileSync("ps", ["-eo", "pid,ppid,args"], { encoding: "utf8" })
					.split("\n")
					.filter((line) => /yaa|electron/i.test(line))
					.join("\n");
	} catch (error) {
		return `No list of processes: ${String(error)}`;
	}
};

// Closing the browser quits the app as closing its window does. The reply
// may never come, as the connection goes with the browser; the exit counts.
export const quit = async ({ child, page, browser }: App) => {
	const exited = once(child, "exit", {
		signal: AbortSignal.timeout(COMMAND_TIMEOUT_MS),
	});
	page.close();
	browser.send("Browser.close").catch(() => undefined);
	await exited.catch((error: unknown) => {
		throw new Error(
			`The app did not quit: ${String(error)}\n${appProcesses()}`,
		);
	});
	browser.close();
	running = undefined;
};
