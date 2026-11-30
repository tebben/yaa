import type { GitStash } from "@yaa/contracts/git";
import { parseStashes } from "./parse-stashes.ts";
import type { Repository } from "./repository.ts";

// The stash list is the repository's, shared by its worktrees, and its
// entries move as others come and go, so one is named by its commit.
export const createStashes = ({ run, exclusive }: Repository) => {
	const list = async (dir: string): Promise<GitStash[]> =>
		parseStashes(
			await run(dir, ["stash", "list", "-z", "--format=%H%x00%ct%x00%gs"]),
		);
	// Where the stash is in the list now; call under the repository's queue.
	const entry = async (dir: string, hash: string) => {
		const at = (await list(dir)).findIndex((stash) => stash.hash === hash);
		if (at < 0) throw new Error("That stash is gone");
		return `stash@{${at}}`;
	};
	const drop = async (dir: string, hash: string) => {
		await run(dir, ["stash", "drop", "--quiet", await entry(dir, hash)]);
	};
	return {
		list,
		push: (dir: string, message: string) =>
			exclusive(dir, async () => {
				const before = (await list(dir))[0]?.hash;
				await run(dir, [
					"stash",
					"push",
					"--include-untracked",
					...(message.trim() === "" ? [] : ["--message", message]),
				]);
				// Git succeeds with nothing to stash.
				if ((await list(dir))[0]?.hash === before) {
					throw new Error("There are no changes to stash");
				}
			}),
		// Runs `apply` on the stash, and drops it once that succeeded and
		// `remove` says so.
		apply: (
			dir: string,
			hash: string,
			apply: (args: string[]) => Promise<boolean>,
			remove: boolean,
		) =>
			exclusive(dir, async () => {
				await entry(dir, hash);
				const conflicts = await apply(["stash", "apply", "--quiet", hash]);
				if (remove && !conflicts) await drop(dir, hash);
				return conflicts;
			}),
		drop: (dir: string, hash: string) => exclusive(dir, () => drop(dir, hash)),
	};
};

export type Stashes = ReturnType<typeof createStashes>;
