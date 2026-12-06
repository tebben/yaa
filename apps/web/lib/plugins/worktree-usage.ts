import type { Disposable } from "@yaa/contracts/protocol";
import type { WorktreeUsage } from "@yaa/plugin-api/ui";
import type { CoreConnection } from "../core-connection.ts";

type WorktreeUsageOptions = {
	core: CoreConnection;
	worktree: string;
	// Disposes what the view leaves registered when it closes.
	track(disposable: Disposable): Disposable;
};

// One view's access to its worktree's usage.
export const createWorktreeUsage = ({
	core: { client, onRestart },
	worktree,
	track,
}: WorktreeUsageOptions): WorktreeUsage => ({
	watch(listener, failed) {
		// Only the answer to the latest read counts.
		let latest = 0;
		let disposed = false;
		const read = () => {
			const asked = ++latest;
			const current = () => !disposed && asked === latest;
			client.request("usage.worktree", { worktree }).then(
				({ groups }) => {
					if (current()) listener(groups);
				},
				(reason: unknown) => {
					if (current()) failed(reason);
				},
			);
		};
		const changes = client.subscribe("usage.changed", (changed) => {
			if (changed.worktree === worktree) read();
		});
		const prices = client.subscribe("usage.pricesChanged", read);
		// A core that started again may have recorded turns it never said.
		const restart = onRestart(read);
		read();
		return track({
			dispose() {
				disposed = true;
				changes.dispose();
				prices.dispose();
				restart.dispose();
			},
		});
	},
});
