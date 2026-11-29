import { describe, expect, it } from "vitest";
import { editedFiles, type TranscriptItem } from "../transcript.ts";

const edit = (key: number, path: string, before: string, after: string) =>
	({
		key,
		at: undefined,
		until: undefined,
		kind: "tool",
		toolCallId: String(key),
		title: "Edit",
		tool: "edit",
		name: undefined,
		input: {},
		status: "completed",
		locations: [],
		output: [{ type: "diff", path, oldText: before, newText: after }],
	}) satisfies TranscriptItem;

describe("editedFiles", () => {
	it("adds up the edits of each file, in the order first changed", () => {
		const files = editedFiles(
			[
				edit(0, "/work/a.ts", "one\n", "one\ntwo\n"),
				edit(1, "/work/b.ts", "x\n", "y\n"),
				edit(2, "/work/a.ts", "one\ntwo\n", "one\n"),
			],
			"/work",
		);
		expect(files).toEqual([
			{ path: "a.ts", added: 1, removed: 1 },
			{ path: "b.ts", added: 1, removed: 1 },
		]);
	});

	it("leaves out a file that is not in the worktree", () => {
		expect(editedFiles([edit(0, "/elsewhere/a.ts", "", "x")], "/work")).toEqual(
			[],
		);
	});
});
