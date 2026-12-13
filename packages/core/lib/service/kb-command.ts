import { access, chmod, copyFile, mkdir, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { delimiter, join } from "node:path";
import type { KbCommandState } from "@yaa/contracts/process-control";

// A value in single quotes, as sh reads it.
const quoted = (value: string) => `'${value.replace(/'/g, "'\\''")}'`;

// The script `yaa-kb` is: yaa's own program in Node mode runs the command's
// bundle, kept in the data folder so an AppImage's update or unmounting
// leaves it in place. It names the data folder, and the command that starts
// yaa in the background, as JSON, for when the core does not run.
export const kbCommandScript = ({
	program,
	script,
	dataDir,
	app,
}: {
	program: string;
	script: string;
	dataDir: string;
	app: readonly string[];
}): string =>
	[
		"#!/bin/sh",
		"# yaa-kb: yaa's knowledge base from the command line. Written by yaa;",
		"# installing it again from yaa replaces it.",
		`export YAA_DATA_DIR=${quoted(dataDir)}`,
		`export YAA_APP=${quoted(JSON.stringify(app))}`,
		`ELECTRON_RUN_AS_NODE=1 exec ${quoted(program)} ${quoted(script)} "$@"`,
		"",
	].join("\n");

// Installs `yaa-kb` in ~/.local/bin, and keeps the bundle it runs current
// (docs/spec/16-knowledge-base.md, Without yaa).
export const createKbCommand = ({
	dataDir,
	bundle,
	app,
}: {
	dataDir: string;
	// The bundle the app ships.
	bundle: string;
	// The command that starts yaa in the background.
	app: readonly string[];
}) => {
	const bin = join(homedir(), ".local", "bin");
	const path = join(bin, "yaa-kb");
	const script = join(dataDir, "bin", "yaa-kb.js");
	const exists = (file: string) =>
		access(file).then(
			() => true,
			() => false,
		);
	const copyBundle = async () => {
		await mkdir(join(dataDir, "bin"), { recursive: true });
		await copyFile(bundle, script);
	};
	const state = async (): Promise<KbCommandState> => ({
		installed: await exists(path),
		path,
		onPath: (process.env["PATH"] ?? "").split(delimiter).includes(bin),
	});
	return {
		state,
		async install() {
			const [program] = app;
			if (program === undefined) throw new Error("No program starts yaa");
			await copyBundle();
			await mkdir(bin, { recursive: true });
			await writeFile(path, kbCommandScript({ program, script, dataDir, app }));
			await chmod(path, 0o755);
			return state();
		},
		// A new yaa brings a new bundle: an installed command runs it.
		async refresh() {
			if (await exists(path)) await copyBundle();
		},
	};
};
