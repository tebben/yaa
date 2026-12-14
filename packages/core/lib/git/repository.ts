import { errorMessage } from "@yaa/contracts/errors";
import { createKeyedQueue, type KeyedQueue } from "./keyed-queue.ts";
import { parseWorktreeList } from "./parse-worktree-list.ts";
import type { MachineAt, RunGit } from "./run-git.ts";

// What the parts of the git service share. All worktrees of a project share
// one .git directory, so commands that change it run one at a time per
// repository, under its main checkout; commands that change a checkout's
// index run one at a time per checkout. Reading commands run straight away.
export type Repository = {
	// Where each repository is.
	machineAt: MachineAt;
	run: RunGit;
	queue: KeyedQueue;
	indexes: KeyedQueue;
	// The folder of the main checkout of the repository holding `dir`.
	mainCheckout(dir: string): Promise<string>;
	// Whether the checked out branch has no commit yet.
	unborn(dir: string): Promise<boolean>;
	// Runs a task that changes both the repository and the checkout.
	exclusive<T>(dir: string, task: () => Promise<T>): Promise<T>;
};

const notRepository = (dir: string) =>
	`${dir} is not in a git repository. Choose a repository's folder, or run git init there.`;

export const createRepository = (
	machineAt: MachineAt,
	run: RunGit,
): Repository => {
	const queue = createKeyedQueue();
	const indexes = createKeyedQueue();
	const mainCheckout = async (dir: string) => {
		const listed = await run(dir, ["worktree", "list", "--porcelain"]).catch(
			(error: unknown) => {
				throw /not a git repository/.test(errorMessage(error))
					? new Error(notRepository(dir))
					: error;
			},
		);
		const [main] = parseWorktreeList(listed);
		if (main === undefined) throw new Error(notRepository(dir));
		if (main.bare) throw new Error(`${main.path} is a bare repository`);
		return main.path;
	};
	return {
		machineAt,
		run,
		queue,
		indexes,
		mainCheckout,
		// Asks whether HEAD names an object, which does not read the checkout.
		unborn: async (dir) =>
			(await run(dir, ["cat-file", "--batch-check"], "HEAD\n")) ===
			"HEAD missing\n",
		async exclusive(dir, task) {
			const repo = await mainCheckout(dir);
			return queue.run(repo, () => indexes.run(dir, task));
		},
	};
};
