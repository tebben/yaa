import { join } from "node:path";
import type { GitOperation } from "@yaa/contracts/git";
import type { Repository } from "./repository.ts";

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
	{ run, machineAt }: Repository,
	dir: string,
	gitDir: string,
): Promise<OperationState | undefined> => {
	const { files } = machineAt(dir);
	// The text of a file in the git folder, trimmed; undefined without one.
	const readState = async (name: string) =>
		(await files.read(join(gitDir, name)))?.toString().trim();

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
		if ((await files.stat(join(gitDir, folder))) === undefined) continue;
		const read = (name: string) => readState(`${folder}/${name}`);
		return {
			operation: {
				kind: "rebase",
				step: number(await read(step)),
				total: number(await read(total)),
				...(await named(await readState("REBASE_HEAD"))),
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
		const other = (await readState(file))?.split("\n")[0];
		if (other === undefined) continue;
		return {
			operation: { kind, step: null, total: null, ...(await named(other)) },
			other,
			moving: undefined,
		};
	}
	return undefined;
};
