import { readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import type { GitOperation } from "@yaa/contracts/git";
import type { Repository } from "./repository.ts";

// The text of a file in the git folder, trimmed; undefined without one.
const readState = (gitDir: string, name: string) =>
	readFile(join(gitDir, name), "utf8").then(
		(text) => text.trim(),
		(error: unknown) => {
			if (error instanceof Error && "code" in error && error.code === "ENOENT")
				return undefined;
			throw error;
		},
	);

const exists = (path: string) =>
	stat(path).then(
		() => true,
		() => false,
	);

const number = (text: string | undefined) =>
	text === undefined ? null : Number(text);

export type OperationState = {
	operation: GitOperation;
	// The commit a rebase builds on, or the full hash of the one being
	// applied by the others.
	other: string | undefined;
	// The branch a rebase moves.
	moving: string | undefined;
};

// What git stopped in the middle of in a checkout, from what it left in the
// checkout's git folder.
export const readOperation = async (
	{ run }: Repository,
	dir: string,
	gitDir: string,
): Promise<OperationState | undefined> => {
	const named = async (hash: string | undefined) => ({
		commit: hash?.slice(0, 7) ?? null,
		subject:
			hash === undefined
				? null
				: (await run(dir, ["log", "-1", "--format=%s", hash])).trim(),
	});
	for (const [folder, step, total] of [
		["rebase-merge", "msgnum", "end"],
		["rebase-apply", "next", "last"],
	] as const) {
		if (!(await exists(join(gitDir, folder)))) continue;
		const read = (name: string) => readState(gitDir, `${folder}/${name}`);
		return {
			operation: {
				kind: "rebase",
				step: number(await read(step)),
				total: number(await read(total)),
				...(await named(await readState(gitDir, "REBASE_HEAD"))),
			},
			other: await read("onto"),
			moving: (await read("head-name"))?.replace(/^refs\/heads\//, ""),
		};
	}
	for (const [file, kind] of [
		["MERGE_HEAD", "merge"],
		["CHERRY_PICK_HEAD", "cherryPick"],
		["REVERT_HEAD", "revert"],
	] as const) {
		const other = (await readState(gitDir, file))?.split("\n")[0];
		if (other === undefined) continue;
		return {
			operation: { kind, step: null, total: null, ...(await named(other)) },
			other,
			moving: undefined,
		};
	}
	return undefined;
};
