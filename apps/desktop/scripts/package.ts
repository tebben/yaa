// Packages the built app for the system it runs on into
// apps/desktop/release, publishing nothing: the release workflow uploads the
// files. Each system builds its own (electron-builder.yml). Arguments name
// the targets, so `AppImage deb` builds only those two on Linux.
import { join } from "node:path";
import spawn from "cross-spawn";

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
// cross-spawn runs electron-builder on Windows too, where it is a batch file.
const { status, error } = spawn.sync(
	"electron-builder",
	[system.flag, ...process.argv.slice(2), system.arch, "--publish", "never"],
	{ cwd: join(import.meta.dirname, ".."), stdio: "inherit" },
);
// cross-spawn leaves the error null, not undefined, after a start.
if (error instanceof Error) throw error;
if (status !== 0) process.exit(status ?? 1);
