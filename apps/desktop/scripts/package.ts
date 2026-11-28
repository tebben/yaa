// Packages the built app for Linux into apps/desktop/release, publishing
// nothing: the release workflow uploads the files. Arguments go to
// electron-builder after --linux, so `AppImage deb` builds only those two.
import { execFileSync } from "node:child_process";
import { join } from "node:path";

import "./notices.ts";

execFileSync(
	"electron-builder",
	["--linux", ...process.argv.slice(2), "--x64", "--publish", "never"],
	{ cwd: join(import.meta.dirname, ".."), stdio: "inherit" },
);
