// Packages the built app for the system it runs on into
// apps/desktop/release, publishing nothing: the release workflow uploads the
// files. Each system builds its own (electron-builder.yml). Arguments name
// the targets, so `AppImage deb` builds only those two on Linux.
import { execFileSync } from "node:child_process";
import { join } from "node:path";

import "./notices.ts";

// The system's flag and the one architecture each ships for
// (docs/spec/12-stack-packaging.md).
const SYSTEMS: Partial<
	Record<NodeJS.Platform, { flag: string; arch: string }>
> = {
	linux: { flag: "--linux", arch: "--x64" },
	darwin: { flag: "--mac", arch: "--arm64" },
	win32: { flag: "--win", arch: "--x64" },
};

const system = SYSTEMS[process.platform];
if (system === undefined) {
	throw new Error(`yaa is not packaged for ${process.platform}`);
}
execFileSync(
	"electron-builder",
	[system.flag, ...process.argv.slice(2), system.arch, "--publish", "never"],
	{
		cwd: join(import.meta.dirname, ".."),
		stdio: "inherit",
		// electron-builder is a .cmd script on Windows.
		shell: process.platform === "win32",
	},
);
