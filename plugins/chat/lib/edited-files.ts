import { changeLines } from "./change-lines.ts";
import { worktreeFile } from "./file-reference.ts";
import type { TranscriptItem } from "./transcript.ts";

// A file of the worktree the agent changed in this chat, with how many lines
// its edits added and removed.
export type EditedFile = { path: string; added: number; removed: number };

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
			for (const { kind } of changeLines(output.oldText, output.newText)) {
				if (kind === "added") file.added += 1;
				else if (kind === "removed") file.removed += 1;
			}
			files.set(path, file);
		}
	}
	return [...files.values()];
};
