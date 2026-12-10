import { changeLines } from "./change-lines.ts";
import { worktreeFile } from "./file-reference.ts";
import type { ToolOutput, TranscriptItem } from "./transcript.ts";

// A file of the worktree the agent changed in this chat, with how many lines
// its edits added and removed.
export type EditedFile = { path: string; added: number; removed: number };

type Diff = Extract<ToolOutput, { type: "diff" }>;

// Each edit's lines are counted once: a streaming chat asks for the list on
// every frame, and its earlier edits stay the same objects.
const counted = new WeakMap<Diff, { added: number; removed: number }>();
const countsOf = (diff: Diff) => {
	let counts = counted.get(diff);
	if (counts === undefined) {
		counts = { added: 0, removed: 0 };
		for (const { kind } of changeLines(diff.oldText, diff.newText)) {
			if (kind === "added") counts.added += 1;
			else if (kind === "removed") counts.removed += 1;
		}
		counted.set(diff, counts);
	}
	return counts;
};

// The files the chat's tool calls changed, in the order they were first
// changed, with their edits added up. A file outside the worktree is left out.
export const editedFiles = (
	items: readonly TranscriptItem[],
	root: string,
): EditedFile[] => {
	const files = new Map<string, EditedFile>();
	for (const item of items) {
		if (item.kind !== "tool") continue;
		for (const output of item.output) {
			if (output.type !== "diff") continue;
			const path = worktreeFile(output.path, root);
			if (path === undefined) continue;
			const file = files.get(path) ?? { path, added: 0, removed: 0 };
			const { added, removed } = countsOf(output);
			file.added += added;
			file.removed += removed;
			files.set(path, file);
		}
	}
	return [...files.values()];
};
