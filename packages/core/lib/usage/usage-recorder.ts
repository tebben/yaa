import type { AgentEvent } from "@yaa/contracts/agent-events";
import { errorData, type Logger } from "@yaa/contracts/log";
import type { UsageStore } from "../storage/usage-store.ts";
import { turnUsage } from "./turn-usage.ts";

export type EndedTurn = {
	worktree: string;
	chat: string;
	provider: string;
	// The chat's events, the one that ended the turn last.
	events: readonly AgentEvent[];
	// When the turn stopped running; epoch milliseconds.
	end: number;
};

type UsageRecorderOptions = {
	store: Pick<UsageStore, "add" | "owner">;
	// The branch checked out in a folder; rejects when it is on none.
	branch(path: string): Promise<string>;
	// A worktree's usage grew.
	changed(worktree: string): void;
	log: Logger;
};

// Writes the usage table as turns end.
export const createUsageRecorder = ({
	store,
	branch,
	changed,
	log,
}: UsageRecorderOptions) => ({
	async turnEnded({ worktree, chat, provider, events, end }: EndedTurn) {
		try {
			const used = turnUsage(events, end);
			if (used === undefined) return;
			// Read at once: the worktree may be removed before git answers.
			const owner = store.owner(worktree);
			if (owner === undefined) return;
			// A folder that is gone, or on no branch, leaves the one yaa knows.
			const checkedOut =
				owner.path === undefined
					? undefined
					: await branch(owner.path).catch(() => undefined);
			store.add({
				...used,
				endedAt: end,
				project: owner.project,
				worktree,
				branch: checkedOut ?? owner.branch,
				chat,
				provider,
			});
			changed(worktree);
		} catch (error) {
			log
				.forWorktree(worktree)
				.error("recording a turn's usage failed", errorData(error));
		}
	},
});

export type UsageRecorder = ReturnType<typeof createUsageRecorder>;
