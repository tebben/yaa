import type { CoreProtocol } from "@yaa/contracts/core-protocol";
import type { Handlers } from "@yaa/contracts/server";
import type { WorktreeQuota } from "@yaa/contracts/usage-protocol";
import type { Quotas } from "./quotas.ts";

type QuotaRequestsOptions = {
	quotas: Pick<Quotas, "read">;
	// The SSH host a worktree is on, undefined on this machine.
	host(worktree: string): string | undefined;
	// The worktree's active chat, undefined while it has none.
	chat(worktree: string): WorktreeQuota["chat"] | undefined;
};

export const createQuotaRequests = ({
	quotas,
	host,
	chat,
}: QuotaRequestsOptions): Pick<Handlers<CoreProtocol>, "usage.quota"> => ({
	"usage.quota": async ({ worktree, refresh }) => {
		const on = host(worktree);
		return {
			host: on ?? null,
			providers: await quotas.read(on, refresh ?? false),
			chat: chat(worktree) ?? null,
		};
	},
});
