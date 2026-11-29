import { errorMessage } from "@yaa/contracts/errors";
import type { UpdateState } from "@yaa/contracts/updates";
import { updateNotice } from "../../update-notice.ts";
import type { CoreClient } from "../core-connection.ts";

type UpdatesOptions = {
	client: CoreClient;
	report(message: string): void;
	// Whether an agent is at work in any worktree.
	working(): boolean;
};

// The app's own updates as core knows them, and the two things the user can
// do about them.
export const createUpdates = ({ client, report, working }: UpdatesOptions) => {
	let state = $state<UpdateState>({ kind: "unavailable" });
	let asked = $state(false);
	let confirming = $state(false);

	const failed = (reason: unknown) => report(`Update: ${errorMessage(reason)}`);
	client.subscribe("updates.changed", (next) => {
		state = next.state;
		if (state.kind !== "ready") confirming = false;
	});
	client.request("updates.get", {}).then((result) => {
		state = result.state;
	}, failed);

	return {
		get ready() {
			return state.kind === "ready";
		},
		get notice() {
			return updateNotice({ state, asked, confirming });
		},
		check() {
			asked = true;
			// A build that cannot update says so without asking core.
			if (state.kind !== "unavailable") {
				client.request("updates.check", {}).catch(failed);
			}
		},
		install() {
			if (working() && !confirming) {
				confirming = true;
				return;
			}
			client.request("updates.install", {}).catch(failed);
		},
	};
};

export type UpdatesController = ReturnType<typeof createUpdates>;
