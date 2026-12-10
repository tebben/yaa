import type { SessionEvent } from "@yaa/contracts/agent-events";
import type { Reviews } from "./reviews.ts";

// What a chat's event means for the worktree's review: its queue changed, a
// review action started, or a turn ended (docs/spec/14-review.md).
export const reviewSessionEvent = (
	reviews: Pick<Reviews, "queueChanged" | "promptStarted" | "turnEnded">,
	{ worktree, sessionId, event }: SessionEvent,
) => {
	switch (event.type) {
		case "queue":
			reviews.queueChanged(worktree, sessionId);
			return;
		case "prompt":
			if (event.review !== undefined) {
				void reviews.promptStarted(sessionId, event.review);
			}
			return;
		case "turn.end":
			reviews.turnEnded(sessionId, event.stopReason !== "cancelled");
			return;
		case "error":
		case "interrupted":
			reviews.turnEnded(sessionId, false);
			return;
	}
};
