import type { CoreProtocol } from "@yaa/contracts/core-protocol";
import type { Handlers } from "@yaa/contracts/server";
import type { usageRequests } from "@yaa/contracts/usage-protocol";
import type { UsageStore } from "../storage/usage-store.ts";

export const createUsageRequests = (
	usage: Pick<UsageStore, "worktree" | "project">,
): Pick<Handlers<CoreProtocol>, keyof typeof usageRequests> => ({
	"usage.worktree": ({ worktree }) => ({ groups: usage.worktree(worktree) }),
	"usage.project": ({ project, since }) => ({
		worktrees: usage.project(project, since),
	}),
});
