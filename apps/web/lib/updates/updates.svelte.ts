import { errorMessage } from "@yaa/contracts/errors";
import type { UpdateState } from "@yaa/contracts/updates";
import { updateNotice } from "../../update-notice.ts";
import type { CoreConnection } from "../core-connection.ts";

type UpdatesOptions = {
	core: CoreConnection;
	report(message: string): void;
	// Whether an agent is at work in any worktree.
	working(): boolean;
};

// The app's own updates as core knows them, and what the user can do about
// them.
export const createUpdates = ({
	core: { client, onRestart },
	report,
	working,
}: UpdatesOptions) => {
	let state = $state<UpdateState>({ kind: "unavailable" });
	let asked = $state(false);
	let confirming = $state(false);

	const failed = (reason: unknown) => report(`Update: ${errorMessage(reason)}`);
	client.subscribe("updates.changed", (next) => {
		state = next.state;
		if (state.kind !== "ready") confirming = false;
	});
	// Read at start and again from a restarted core, whose changes while it
	// was down sent no events.
	const read = () => {
		client.request("updates.get", {}).then((result) => {
			state = result.state;
		}, failed);
	};
	read();
	onRestart(read);

	return {
		get ready() {
			return state.kind === "ready";
		},
		get available() {
			return state.kind === "available";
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
		// Opens the release page of one this build cannot install itself.
		download() {
			client.request("updates.install", {}).catch(failed);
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
