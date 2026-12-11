import type { AgentEvent } from "@yaa/contracts/agent-events";
import { errorData, type Logger } from "@yaa/contracts/log";
import type { RequestUsage } from "@yaa/contracts/providers";
import type { TokenReport } from "@yaa/contracts/usage-protocol";
import type { UsageStore } from "../storage/usage-store.ts";
import { usageByModel } from "./usage-by-model.ts";
import { workUsage } from "./work-usage.ts";

export type ChatWork = {
	worktree: string;
	chat: string;
	provider: string;
	// The agent's id for the chat's session.
	agentSession: string;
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
	// What the requests of an agent session that ended after `after` and up to
	// `until` used, from the agent's own record; undefined when the provider
	// reads none. The record is on the machine the worktree is on.
	requestUsage(
		provider: string,
		worktree: string,
		request: { session: string; after: number; until: number },
	): Promise<RequestUsage[] | undefined>;
	// A worktree's usage grew.
	changed(worktree: string, project: string): void;
	log: Logger;
};

// Writes the usage table as agents' work ends.
export const createUsageRecorder = ({
	store,
	branch,
	tokenReport,
	requestUsage,
	changed,
	log,
}: UsageRecorderOptions) => ({
	// Records the work the chat's last event ended, if it ended any. The events
	// are read before this first waits.
	async record({
		worktree,
		chat,
		provider,
		agentSession,
		events,
		end,
	}: ChatWork) {
		try {
			const report = tokenReport(provider);
			const used = workUsage(events, end, report);
			if (used === undefined) return;
			// Read at once: the worktree may be removed before the agent's record
			// or git answers.
			const owner = store.owner(worktree);
			if (owner === undefined) return;
			// The agent's own record of the work, when its provider reads it. One
			// that fails or says nothing leaves the report the agent gave.
			const requests = await requestUsage(provider, worktree, {
				session: agentSession,
				after: used.startedAt,
				until: end,
			}).catch((error: unknown) => {
				log
					.forWorktree(worktree)
					.warn("reading the agent's usage failed", errorData(error));
				return undefined;
			});
			const byModel = usageByModel(requests ?? [], report);
			// A folder that is gone, or on no branch, leaves the one yaa knows.
			const checkedOut =
				owner.path === undefined
					? undefined
					: await branch(owner.path).catch(() => undefined);
			const row = {
				endedAt: end,
				project: owner.project,
				worktree,
				branch: checkedOut ?? owner.branch,
				chat,
				provider,
			};
			// The work is one row, and another for each further model it used,
			// which counts for no turn and no time
			// (docs/decisions/0107-provider-reads-its-own-usage.md).
			if (byModel.length === 0) {
				store.add({ ...row, ...used });
			} else {
				for (const [index, { model, tokens }] of byModel.entries()) {
					store.add({
						...row,
						model,
						tokens,
						agentTime: index === 0 ? used.agentTime : 0,
						turn: index === 0 && used.turn,
					});
				}
			}
			changed(worktree, owner.project);
		} catch (error) {
			log
				.forWorktree(worktree)
				.error("recording usage failed", errorData(error));
		}
	},
});

export type UsageRecorder = ReturnType<typeof createUsageRecorder>;
