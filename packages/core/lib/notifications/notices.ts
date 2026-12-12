import { checksHeadline, checksTone } from "@yaa/contracts/change-requests";
import type { NotificationEvent } from "@yaa/contracts/notifications";
import type { CheckJob } from "@yaa/contracts/source-control";
import {
	STATE_LABELS,
	type StateDetail,
	type WorktreeState,
} from "@yaa/contracts/worktree-state";

// The names a notification's title is made of.
export type NoticePlace = { project: string; branch: string };

export type Notice = {
	title: string;
	body: string;
	// The state whose colour the icon's ring takes.
	state: WorktreeState;
};

// The states that notify when a worktree enters them, with their event.
export const STATE_EVENTS: Partial<Record<WorktreeState, NotificationEvent>> = {
	attention: "attention",
	error: "error",
	unread: "unread",
	done: "done",
};

// How much of a reason the body keeps: its first line, cut short.
const REASON_LENGTH = 120;

const firstLine = (text: string) => {
	const [line = ""] = text.trim().split("\n");
	return line.length > REASON_LENGTH
		? `${line.slice(0, REASON_LENGTH - 1)}…`
		: line;
};

const title = ({ project, branch }: NoticePlace) => `${project} · ${branch}`;

// A worktree that entered a state: the state's name, then the switcher's
// reason line when there is one.
export const stateNotice = (
	place: NoticePlace,
	state: WorktreeState,
	detail: StateDetail | undefined,
): Notice => {
	const reason = detail?.reason && firstLine(detail.reason.text);
	return {
		title: title(place),
		body: reason ? `${STATE_LABELS[state]}: ${reason}` : STATE_LABELS[state],
		state,
	};
};

// A request whose checks finished: green when they passed, red when any
// failed.
export const checksNotice = (
	place: NoticePlace,
	checks: readonly CheckJob[],
): Notice => {
	const failed = checksTone(checks) === "failed";
	return {
		title: title(place),
		body: `Checks ${failed ? "failed" : "passed"}: ${checksHeadline(checks)}`,
		state: failed ? "error" : "done",
	};
};
