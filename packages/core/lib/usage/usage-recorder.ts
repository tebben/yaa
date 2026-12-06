import type { AgentEvent } from "@yaa/contracts/agent-events";
import { errorData, type Logger } from "@yaa/contracts/log";
import type { TokenReport } from "@yaa/contracts/usage-protocol";
import type { UsageStore } from "../storage/usage-store.ts";
import { workUsage } from "./work-usage.ts";

export type ChatWork = {
	worktree: string;
	chat: string;
	provider: string;
	// The chat's events so far.
	events: readonly AgentEvent[];
	// When the last of them stopped the work it ends; epoch milliseconds.
	end: number;
};

type UsageRecorderOptions = {
	store: Pick<UsageStore, "add" | "owner">;
	// The branch checked out in a folder; rejects when it is on none.
	branch(path: string): Promise<string>;
	// How the provider's agent reports its tokens.
	tokenReport(provider: string): TokenReport;
	// A worktree's usage grew.
	changed(worktree: string, project: string): void;
	log: Logger;
};

// Writes the usage table as agents' work ends.
export const createUsageRecorder = ({
	store,
	branch,
	tokenReport,
	changed,
	log,
}: UsageRecorderOptions) => ({
	// Records the work the chat's last event ended, if it ended any. The events
	// are read before this first waits.
	async record({ worktree, chat, provider, events, end }: ChatWork) {
		try {
			const used = workUsage(events, end, tokenReport(provider));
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
			changed(worktree, owner.project);
		} catch (error) {
			log
				.forWorktree(worktree)
				.error("recording usage failed", errorData(error));
		}
	},
});

export type UsageRecorder = ReturnType<typeof createUsageRecorder>;
