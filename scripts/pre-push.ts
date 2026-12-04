import { execFileSync, spawnSync } from "node:child_process";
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

const checks = checksFor(changedFiles());
run("pnpm", ["run", "check:static"]);
if (checks.tests !== "none") {
	run("pnpm", ["run", checks.tests === "all" ? "test" : "test:changed"]);
}
if (!checks.smoke) {
	console.log("Pre-push: only docs and tests changed, so no smoke test.");
} else if (process.platform === "linux") {
	// The window fits itself to the screen, and some distributions' default,
	// 640x480, is too small for the smoke test.
	run("xvfb-run", [
		"--auto-servernum",
		"--server-args=-screen 0 1280x1024x24",
		"pnpm",
		"run",
		"smoke",
	]);
} else {
	run("pnpm", ["run", "smoke"]);
}
