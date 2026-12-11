import { changeLines } from "./change-lines.ts";
import { type ReviewCall, reviewCall } from "./review-chat.ts";
import type { TranscriptItem } from "./transcript.ts";

type Tool = Extract<TranscriptItem, { kind: "tool" }>;
// A thinking item shares its shape with a message.
export type ThinkingItem = Extract<
	TranscriptItem,
	{ kind: "message" | "thinking" }
> & { kind: "thinking" };

// What an agent does between what it writes: thinking and tool calls.
export type ActivityItem = Tool | ThinkingItem;

// The transcript as it is laid out: each item alone, except a run of
// activity, which goes in one group that folds.
export type Block =
	| { kind: "item"; key: number; item: TranscriptItem }
	| { kind: "activity"; key: number; items: ActivityItem[] };

const CHANGES = new Set<Tool["tool"]>(["edit", "delete", "move"]);

// A change to a file stays on its own, so it is never folded out of sight.
const isActivity = (item: TranscriptItem): item is ActivityItem =>
	item.kind === "thinking" ||
	(item.kind === "tool" &&
		!CHANGES.has(item.tool) &&
		!item.output.some((output) => output.type === "diff"));

export const blocks = (items: readonly TranscriptItem[]): Block[] => {
	const list: Block[] = [];
	for (const item of items) {
		const last = list.at(-1);
		if (!isActivity(item)) {
			list.push({ kind: "item", key: item.key, item });
		} else if (last?.kind === "activity") {
			last.items.push(item);
		} else list.push({ kind: "activity", key: item.key, items: [item] });
	}
	return list;
};

// What a tool call is, as far as the agent says: a skill it loaded, a call
// to one of the review tools or to another MCP server's tool, a search, a
// command, a fetch or a read.
export type ToolFace =
	| { type: "skill"; name: string }
	| { type: "review"; call: ReviewCall }
	| { type: "mcp"; server: string; tool: string }
	| { type: "search"; query: string | undefined }
	| { type: "execute"; command: string }
	| { type: "fetch"; url: string | undefined }
	| { type: "read" }
	| { type: "other" };

const text = (value: string | number | boolean | undefined) =>
	typeof value === "string" && value !== "" ? value : undefined;

export const toolFace = ({ name, input, tool, title }: Tool): ToolFace => {
	const skill = text(input["skill"]);
	if (skill !== undefined) return { type: "skill", name: skill };
	// An agent that names no tool has it in the title.
	const review = reviewCall(name ?? title, input);
	if (review !== undefined) return { type: "review", call: review };
	if (name?.startsWith("mcp__")) {
		const [, server = "", ...rest] = name.split("__");
		return { type: "mcp", server, tool: rest.join("__") };
	}
	const pattern = text(input["pattern"]);
	if (tool === "search" || pattern !== undefined) {
		return { type: "search", query: pattern ?? text(input["query"]) };
	}
	if (tool === "execute") {
		return { type: "execute", command: text(input["command"]) ?? title };
	}
	if (tool === "fetch") return { type: "fetch", url: text(input["url"]) };
	if (tool === "read") return { type: "read" };
	return { type: "other" };
};

const plural = (count: number, one: string, many = `${one}s`) =>
	`${count} ${count === 1 ? one : many}`;

// What a group did, in a line: "thought · 2 searches · 3 files · 1 command".
export const summarize = (items: readonly ActivityItem[]): string => {
	const counts = {
		search: 0,
		read: 0,
		execute: 0,
		review: 0,
		mcp: 0,
		skill: 0,
		other: 0,
	};
	let thought = false;
	for (const item of items) {
		if (item.kind === "thinking") {
			thought = true;
			continue;
		}
		const { type } = toolFace(item);
		if (type === "fetch") counts.other += 1;
		else counts[type] += 1;
	}
	return [
		...(thought ? ["thought"] : []),
		...(counts.search > 0 ? [plural(counts.search, "search", "searches")] : []),
		...(counts.read > 0 ? [plural(counts.read, "file")] : []),
		...(counts.execute > 0 ? [plural(counts.execute, "command")] : []),
		...(counts.review > 0 ? [plural(counts.review, "review step")] : []),
		...(counts.mcp > 0 ? [plural(counts.mcp, "MCP call")] : []),
		...(counts.skill > 0 ? [plural(counts.skill, "skill")] : []),
		...(counts.other > 0 ? [plural(counts.other, "other call")] : []),
	].join(" · ");
};

// Splits a shell command into its executable and softened trailing arguments.
export const splitCommand = (
	command: string,
): { head: string; args: string } => {
	const normalized = command.replace(/\s+/g, " ").trim();
	const space = normalized.indexOf(" ");
	return space === -1
		? { head: normalized, args: "" }
		: { head: normalized.slice(0, space), args: normalized.slice(space + 1) };
};

// How long an item or a group took, from when it started to when it was last
// heard of; undefined when core stamped no time.
export const duration = (
	items: readonly TranscriptItem[],
): number | undefined => {
	const starts = items.flatMap(({ at }) => (at === undefined ? [] : [at]));
	const ends = items.flatMap(({ until }) =>
		until === undefined ? [] : [until],
	);
	if (starts.length === 0 || ends.length === 0) return undefined;
	return Math.max(...ends) - Math.min(...starts);
};

// "6s", "1m 12s"; nothing for under a second, which says nothing.
export const formatDuration = (ms: number | undefined): string | undefined => {
	if (ms === undefined || ms < 1000) return undefined;
	const seconds = Math.round(ms / 1000);
	return seconds < 60
		? `${seconds}s`
		: `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
};

// The first line of a thought, which says what it is about.
export const thoughtHeadline = (thought: string): string => {
	const line = thought
		.split("\n")
		.map((part) => part.replace(/[*_`#]/g, "").trim())
		.find((part) => part !== "");
	return line ?? "";
};

// How many lines a tool call's diffs add and remove.
export const changeSize = (item: Tool): { added: number; removed: number } => {
	const size = { added: 0, removed: 0 };
	for (const output of item.output) {
		if (output.type !== "diff") continue;
		for (const { kind } of changeLines(output.oldText, output.newText)) {
			if (kind === "added") size.added += 1;
			else if (kind === "removed") size.removed += 1;
		}
	}
	return size;
};

const STATUS_NOTES = {
	pending: "waiting",
	in_progress: "",
	completed: "",
	failed: "failed",
	stopped: "stopped",
} as const;

// A tool call's state as its row shows it: whether it runs, how long it took
// once it is over, and the note for a state that needs one.
export const toolState = (item: Tool, active: boolean) => ({
	running:
		active && (item.status === "pending" || item.status === "in_progress"),
	took:
		item.status === "completed" || item.status === "failed"
			? formatDuration(duration([item]))
			: undefined,
	note: STATUS_NOTES[item.status],
});
