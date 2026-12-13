// What the footer says about updates (docs/spec/12-stack-packaging.md).
import type { UpdateState } from "@yaa/contracts/updates";

export type UpdateNotice = {
	text: string;
	// The command a button beside the text runs, and what it says.
	action?: { label: string; command: string };
};

export const updateNotice = ({
	state,
	asked,
	confirming,
}: {
	state: UpdateState;
	// The user asked for a check, so its outcome shows even when there is
	// nothing new. An automatic check says nothing unless it finds a release.
	asked: boolean;
	// A restart was asked for while agents work, and waits to be asked again.
	confirming: boolean;
}): UpdateNotice | undefined => {
	switch (state.kind) {
		case "unavailable":
			return asked
				? { text: "This build of yaa does not update itself" }
				: undefined;
		case "idle":
			return undefined;
		case "checking":
			return asked ? { text: "Checking for updates" } : undefined;
		case "current":
			return asked ? { text: "yaa is up to date" } : undefined;
		case "failed":
			return asked ? { text: `Update failed: ${state.reason}` } : undefined;
		case "downloading":
			return { text: `Downloading yaa ${state.version}, ${state.percent}%` };
		case "available":
			return {
				text: `yaa ${state.version} is out`,
				action: { label: "Download", command: "updates.download" },
			};
		case "ready":
			return confirming
				? {
						text: "A restart stops the agents at work",
						action: { label: "Restart anyway", command: "updates.install" },
					}
				: {
						text: `yaa ${state.version} is ready`,
						action: { label: "Restart to update", command: "updates.install" },
					};
	}
};
