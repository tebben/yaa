import type { Disposable } from "@yaa/contracts/protocol";
import type { SubscriptionLimits } from "@yaa/plugin-api/ui";
import type { CoreConnection } from "../core-connection.ts";

type SubscriptionLimitsOptions = {
	core: CoreConnection;
	worktree: string;
	// Disposes what the view leaves registered when it closes.
	track(disposable: Disposable): Disposable;
};

// One view's access to the subscription limits on its worktree's machine.
export const createSubscriptionLimits = ({
	core: { client, onRestart },
	worktree,
	track,
}: SubscriptionLimitsOptions): SubscriptionLimits => ({
	watch(listener, failed) {
		// Only the answer to the latest read counts.
		let latest = 0;
		let disposed = false;
		const read = () => {
			const asked = ++latest;
			const current = () => !disposed && asked === latest;
			client.request("usage.quota", { worktree }).then(
				(quota) => {
					if (current()) listener(quota);
				},
				(reason: unknown) => {
					if (current()) failed(reason);
				},
			);
		};
		const changes = client.subscribe("usage.quotaChanged", read);
		// A core that started again has forgotten what it read.
		const restart = onRestart(read);
		read();
		return track({
			dispose() {
				disposed = true;
				changes.dispose();
				restart.dispose();
			},
		});
	},
	async refresh() {
		await client.request("usage.quota", { worktree, refresh: true });
	},
});
