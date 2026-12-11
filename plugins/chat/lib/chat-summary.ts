import { plainPrompt } from "./plain-prompt.ts";
import type { ConfigOption, Transcript, TranscriptItem } from "./transcript.ts";

// Whether the item waits for the user: a request the agent waits on, or an
// issue draft not yet decided.
const waitsForUser = (item: TranscriptItem): boolean =>
	((item.kind === "permission" || item.kind === "question") &&
		item.answer === undefined) ||
	(item.kind === "issueDraft" && item.outcome === undefined);

// How many issue drafts wait for the user.
export const openDrafts = (items: readonly TranscriptItem[]): number =>
	items.filter(
		(item) => item.kind === "issueDraft" && item.outcome === undefined,
	).length;

// What a list of chats calls one: the agent's title, or what was asked
// first.
export const chatTitle = ({ title, items }: Transcript): string => {
	if (title !== undefined) return title;
	const first = items.find((item) => item.kind === "prompt");
	const line =
		first === undefined
			? undefined
			: plainPrompt(first.text, first.attachments).trim().split("\n")[0];
	return line ? line : "New chat";
};

export type ChatStatus = "idle" | "running" | "needs you" | "error";

// A chat that waits for the user needs them whether a turn runs or not: an
// issue draft waits after its turn has ended.
export const chatStatus = ({ items, running }: Transcript): ChatStatus => {
	if (items.some(waitsForUser)) return "needs you";
	if (!running) return items.at(-1)?.kind === "error" ? "error" : "idle";
	return "running";
};

// The session's option of an ACP category, such as `model`.
export const configOption = (
	{ config }: Transcript,
	category: string,
): ConfigOption | undefined =>
	config.find((option) => option.category === category);

// The chosen value as the agent names it.
export const optionLabel = ({ value, choices }: ConfigOption): string =>
	choices?.find((choice) => choice.value === value)?.label ?? String(value);

// How a turn that did not finish ended, as the transcript says it.
export const stoppedText = (
	reason: Extract<TranscriptItem, { kind: "stopped" }>["reason"],
): string => {
	if (reason === "cancelled") return "Stopped";
	if (reason === "interrupted")
		return "Interrupted: yaa closed during the turn";
	return `Turn ended: ${reason.replaceAll("_", " ")}`;
};
