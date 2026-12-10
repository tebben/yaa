// What a chat's agent is doing right now.
import { openDrafts } from "./chat-summary.ts";
import type { Transcript } from "./transcript.ts";

// Whether it is at work, in a turn or on its own, which can be stopped.
export const isWorking = ({
	running,
	working,
}: Pick<Transcript, "running" | "working">): boolean => running || working;

// What the empty prompt suggests writing: a follow-up while a turn runs,
// changes while an issue draft waits, else a message.
export const promptPlaceholder = (
	transcript: Pick<Transcript, "running" | "steering" | "items">,
): string => {
	if (transcript.running) {
		return transcript.steering
			? "Queue a follow-up. Ctrl+Enter sends it into the turn."
			: "Queue a follow-up for when the turn ends.";
	}
	return openDrafts(transcript.items) > 0
		? "Ask for changes to the draft, or reply"
		: "Message the agent. / for commands.";
};

// What the line above the prompt says once the agent is done and issue
// drafts wait for the user: how many. Undefined while it works or none wait.
export const draftsLabel = (
	transcript: Pick<Transcript, "running" | "working" | "items">,
): string | undefined => {
	const drafts = openDrafts(transcript.items);
	if (drafts === 0 || isWorking(transcript)) return undefined;
	return `Waiting for you · ${drafts} ${drafts === 1 ? "draft" : "drafts"}`;
};

// What the line above the prompt says: that the agent works, or what it waits
// on before it goes on. Undefined when it does neither, and while it waits
// for the user, which the request itself says.
export const activityLabel = (
	transcript: Pick<Transcript, "running" | "working" | "waiting" | "items">,
): string | undefined => {
	const asking = transcript.items.some(
		(item) =>
			(item.kind === "permission" || item.kind === "question") &&
			item.answer === undefined,
	);
	if (asking) return undefined;
	const [first, ...others] = transcript.waiting;
	if (first === undefined) {
		return isWorking(transcript) ? "Working" : undefined;
	}
	const more = others.length === 0 ? "" : ` and ${others.length} more`;
	const waited = `${first.description}${more}`;
	return isWorking(transcript)
		? `Working, with ${waited} in the background`
		: `Waiting on ${waited}`;
};
