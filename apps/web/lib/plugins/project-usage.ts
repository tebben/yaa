import type { Disposable } from "@yaa/contracts/protocol";
import type { ProjectUsage } from "@yaa/plugin-api/ui";
import type { CoreConnection } from "../core-connection.ts";

const MS_PER_DAY = 86_400_000;

type ProjectUsageOptions = {
	core: CoreConnection;
	project: string;
	// Disposes what the view leaves registered when it closes.
	track(disposable: Disposable): Disposable;
};

// One project panel's access to its project's usage.
export const createProjectUsage = ({
	core: { client, onRestart },
	project,
	track,
}: ProjectUsageOptions): ProjectUsage => ({
	watch(days, listener, failed) {
		// Only the answer to the latest read counts.
		let latest = 0;
		let disposed = false;
		const read = () => {
			const asked = ++latest;
			const current = () => !disposed && asked === latest;
			const since =
				days === null ? null : Math.max(0, Date.now() - days * MS_PER_DAY);
			client.request("usage.project", { project, since }).then(
				({ worktrees }) => {
					if (current()) listener(worktrees);
				},
				(reason: unknown) => {
					if (current()) failed(reason);
				},
			);
		};
		const usageChanges = client.subscribe("usage.changed", (changed) => {
			if (changed.project === project) read();
		});
		// Finishing or removing a worktree flips its removed flag in the list.
		const projectChanges = client.subscribe("projects.changed", read);
		const prices = client.subscribe("usage.pricesChanged", read);
		// A core that started again may have recorded turns it never said.
		const restart = onRestart(read);
		read();
		return track({
			dispose() {
				disposed = true;
				usageChanges.dispose();
				projectChanges.dispose();
				prices.dispose();
				restart.dispose();
			},
		});
	},
});
