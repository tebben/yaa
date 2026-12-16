// The agent process core runs when a session leaves skills out: the user's
// `copilot --acp`, in a Copilot home folder of its own whose settings.json
// switches those skills off (lib/skills-overlay.ts). Every other entry links
// to the user's folder, so sign-in, sessions and logs stay there. What the
// CLI wrote in place of a link, or added, goes back to the user's folder
// when it ends, and the folder is removed.
import { spawn } from "node:child_process";
import {
	cp,
	lstat,
	mkdtemp,
	readdir,
	readFile,
	rm,
	symlink,
	writeFile,
} from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import * as z from "zod";
import { OWN_ENTRIES, overlaySettings } from "./lib/skills-overlay.ts";

const command = z.string().min(1).parse(process.env["YAA_COPILOT_COMMAND"]);
const args = z
	.array(z.string())
	.parse(JSON.parse(process.env["YAA_COPILOT_ARGS"] ?? "[]"));
const skills = z
	.array(z.string())
	.parse(JSON.parse(process.env["YAA_COPILOT_SKILLS_OFF"] ?? "[]"));
const home = process.env["COPILOT_HOME"] ?? join(homedir(), ".copilot");

const missing = (reason: unknown) =>
	reason instanceof Error && "code" in reason && reason.code === "ENOENT";

const entriesOf = (folder: string) =>
	readdir(folder).catch((reason: unknown) => {
		if (missing(reason)) return [];
		throw reason;
	});

const readSettings = () =>
	readFile(join(home, "settings.json"), "utf8").catch((reason: unknown) => {
		if (missing(reason)) return undefined;
		throw reason;
	});

const overlay = await mkdtemp(join(tmpdir(), "yaa-copilot-"));
for (const entry of await entriesOf(home)) {
	if (!OWN_ENTRIES.has(entry)) {
		await symlink(join(home, entry), join(overlay, entry));
	}
}
await writeFile(
	join(overlay, "settings.json"),
	overlaySettings(
		await readSettings(),
		skills,
		join(homedir(), ".agents", "skills"),
	),
);

// What the CLI wrote in the overlay itself, back to the user's folder.
const keep = async () => {
	for (const entry of await entriesOf(overlay)) {
		if (OWN_ENTRIES.has(entry)) continue;
		const at = join(overlay, entry);
		if ((await lstat(at)).isSymbolicLink()) continue;
		await cp(at, join(home, entry), { recursive: true, force: true });
	}
};

const child = spawn(command, args, {
	stdio: "inherit",
	env: { ...process.env, COPILOT_HOME: overlay },
});
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const) {
	process.on(signal, () => child.kill(signal));
}
const ended = (code: number) => {
	keep()
		.catch((reason: unknown) => console.error(reason))
		.finally(() =>
			rm(overlay, { recursive: true, force: true }).finally(() =>
				process.exit(code),
			),
		);
};
child.on("error", (reason) => {
	console.error(reason.message);
	ended(1);
});
child.on("exit", (code, signal) => ended(code ?? (signal === null ? 0 : 1)));
