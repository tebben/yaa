import type { GitTask } from "@yaa/contracts/git";
import { createKeyedQueue } from "./keyed-queue.ts";
import type { Repository } from "./repository.ts";
import type { RunNetworkGit } from "./run-network-git.ts";

type Running = { task: GitTask; abort: AbortController };

export type TaskReport = (task: GitTask | null) => void;

// The fetches and pushes under way, one at most per checkout. They update the
// repository's refs, so those of one repository run one at a time, apart from
// its other shared commands, which must not wait for a remote.
export const createNetworkTasks = (
	{ mainCheckout }: Repository,
	network: RunNetworkGit,
) => {
	const queue = createKeyedQueue();
	const running = new Map<string, Running>();

	return {
		current: (dir: string) => running.get(dir)?.task ?? null,
		async run(
			dir: string,
			kind: GitTask["kind"],
			args: readonly string[],
			report: TaskReport,
		) {
			if (running.has(dir)) {
				throw new Error("Git is still talking to the remote");
			}
			const entry: Running = {
				task: { kind, output: "" },
				abort: new AbortController(),
			};
			running.set(dir, entry);
			report(entry.task);
			try {
				await queue.run(await mainCheckout(dir), () =>
					network(dir, args, {
						signal: entry.abort.signal,
						onOutput(output) {
							entry.task = { kind, output };
							report(entry.task);
						},
					}),
				);
			} finally {
				running.delete(dir);
				report(null);
			}
		},
		cancel(dir: string) {
			running.get(dir)?.abort.abort();
		},
		shutdown() {
			for (const { abort } of running.values()) abort.abort();
		},
	};
};

export type NetworkTasks = ReturnType<typeof createNetworkTasks>;
