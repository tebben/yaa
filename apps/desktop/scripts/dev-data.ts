// This worktree's dev app's data folder, as Electron resolves it
// (docs/spec/11-platform-services.md).
import { homedir } from "node:os";
import { join } from "node:path";
import { devInstance } from "@yaa/contracts/dev-instance";

export const devDataDir = () =>
	join(
		process.env["XDG_CONFIG_HOME"] ?? join(homedir(), ".config"),
		devInstance(process.env["YAA_WORKTREE_INDEX"]).name,
	);
