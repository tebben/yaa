// What a chat's agent is doing right now.
import type { Transcript } from "./transcript.ts";

// Whether it is at work, in a turn or on its own, which can be stopped.
export const isWorking = ({
	running,
	working,
}: Pick<Transcript, "running" | "working">): boolean => running || working;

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
