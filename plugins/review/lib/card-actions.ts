import type { Annotation } from "@yaa/contracts/annotations";
import type { ReviewView } from "@yaa/contracts/review";
import type { AgentStatus } from "./review-list.ts";

// What a selected annotation's card offers, by whose change the review is
// of, who wrote the annotation and where it is (docs/spec/14-review.md,
// The review panel).
export type CardActions = {
	// A reviewer's thread: the note is a reply on the host.
	reviewer: boolean;
	// Sent to fix: what the agent is doing with it, in a sentence.
	waiting: string | undefined;
	// Whether it can be sent to be verified again.
	verify: boolean;
	// Someone else's change: whether it goes into the review to publish.
	include: boolean;
	// Fix as a button of its own, or among the rest.
	fix: "button" | "menu" | undefined;
	// The suggested change, where there is one to apply.
	apply: "button" | "menu" | undefined;
	dismiss: "Dismiss" | "Restore" | undefined;
	reopen: boolean;
	more: { value: string; label: string }[];
};

const WAITING: Record<AgentStatus, string> = {
	queued: "Waits for the agent's turn.",
	fixing: "The agent is fixing it.",
	verifying: "The agent is verifying the fix.",
	unconfirmed: "Sent to fix, and the agent has not confirmed the fix.",
	sent: "Sent to the chat.",
};

export const cardActions = (
	one: Annotation,
	review: Pick<ReviewView, "own"> | null,
	status: AgentStatus | undefined,
): CardActions => {
	const own = one.author.kind === "you";
	const reviewer = one.author.kind === "reviewer";
	const open = one.state === "open";
	// Someone else's change is read and answered, not fixed, so its fix is
	// out of the way.
	const theirs = review?.own === false;
	const place = theirs ? "menu" : "button";
	const fix = open ? place : undefined;
	const apply =
		open && one.finding?.suggestion !== undefined ? place : undefined;
	return {
		reviewer,
		waiting:
			one.state === "sent" ? WAITING[status ?? "unconfirmed"] : undefined,
		verify: one.state === "sent" && status === "unconfirmed",
		include: theirs && !reviewer && open,
		fix,
		apply,
		dismiss: own
			? undefined
			: open
				? "Dismiss"
				: one.state === "dismissed"
					? "Restore"
					: undefined,
		reopen: one.state === "resolved",
		more: [
			...(fix === "menu" ? [{ value: "fix", label: "Fix" }] : []),
			...(apply === "menu"
				? [{ value: "apply", label: "Apply suggested change" }]
				: []),
			...(open && reviewer && one.draft === undefined
				? [{ value: "draft", label: "Draft a reply" }]
				: []),
			...(open ? [{ value: "resolve", label: "Mark resolved" }] : []),
			...(theirs
				? []
				: [
						{
							value: "pick",
							label: one.pick === "yes" ? "Unpick" : "Pick to publish",
						},
					]),
			...(own
				? [
						{ value: "edit", label: "Edit" },
						{ value: "delete", label: "Delete" },
					]
				: []),
			{ value: "copy", label: "Copy" },
		],
	};
};
