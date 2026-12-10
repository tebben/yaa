import { execFileSync, spawn, spawnSync } from "node:child_process";
import {
	closeSync,
	mkdtempSync,
	openSync,
	readFileSync,
	rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { changedFiles, checksFor } from "./changes.ts";

const env = { ...process.env };
// Git runs a hook with variables that name this repository, GIT_DIR among
// them in a linked worktree. The tests make repositories of their own, and
// with those set their git commands change this one instead.
const repositoryVariables = execFileSync(
	"git",
	["rev-parse", "--local-env-vars"],
	{ encoding: "utf8" },
);
for (const name of repositoryVariables.split("\n")) delete env[name];
if (process.platform === "linux") {
	delete env["WAYLAND_DISPLAY"];
	delete env["OZONE_PLATFORM"];
	delete env["ELECTRON_ENABLE_WAYLAND"];
	env["XDG_SESSION_TYPE"] = "x11";
}

const run = (command: string, args: string[]) => {
	const result = spawnSync(command, args, { stdio: "inherit", env });
	if (result.error) {
		console.error(`Could not run ${command}: ${result.error.message}`);
		process.exit(1);
	}
	if (result.status !== 0) process.exit(result.status ?? 1);
};

if (process.platform === "linux") {
	const xvfb = spawnSync("xvfb-run", ["--help"], { stdio: "ignore" });
	if (xvfb.error) {
		console.error("Pre-push requires xvfb-run, Xvfb and xauth on Linux.");
		process.exit(1);
	}
}

// Builds the app for the smoke test while the checks run. Its output goes to
// a file, as the checks block this process from reading a pipe, and is shown
// only if it fails.
const buildApp = () =>
	new Promise<void>((resolve) => {
		const folder = mkdtempSync(join(tmpdir(), "yaa-pre-push-"));
		const log = join(folder, "build.log");
		const out = openSync(log, "w");
		const child = spawn("pnpm", ["--filter", "@yaa/desktop", "build"], {
			stdio: ["ignore", out, out],
			env,
		});
		closeSync(out);
		// A failed check ends the hook, and the build with it.
		process.on("exit", () => child.kill());
		const fail = (why: string) => {
			console.error(`Building the app failed: ${why}`);
			console.error(readFileSync(log, "utf8"));
			process.exit(1);
		};
		child.on("error", (error) => fail(error.message));
		child.on("close", (code) => {
			if (code !== 0) fail(`exit code ${code}`);
			rmSync(folder, { recursive: true, force: true });
			resolve();
		});
	});

const checks = checksFor(changedFiles());
const built = checks.smoke ? buildApp() : Promise.resolve();
run("pnpm", ["run", "check:static"]);
if (checks.tests !== "none") {
	run("pnpm", ["run", checks.tests === "all" ? "test" : "test:changed"]);
}
await built;
// The app is built already, so the smoke test runs on its own.
const smoke = "apps/desktop/scripts/smoke.ts";
if (!checks.smoke) {
	console.log("Pre-push: only docs and tests changed, so no smoke test.");
} else if (process.platform === "linux") {
	// The window fits itself to the screen, and some distributions' default,
	// 640x480, is too small for the smoke test.
	run("xvfb-run", [
		"--auto-servernum",
		"--server-args=-screen 0 1280x1024x24",
		"node",
		smoke,
	]);
} else {
	run("node", [smoke]);
}
