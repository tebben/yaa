import { history, redo, undo } from "@codemirror/commands";
import { EditorSelection, type EditorState } from "@codemirror/state";
import { ATTACHMENT_MARK } from "@yaa/contracts/prompt-parts";
import { describe, expect, it } from "vitest";
import {
	draftOf,
	insertAttachments,
	mentionAt,
	plainPrompt,
	promptChips,
	promptState,
} from "../composing.ts";

const at = ATTACHMENT_MARK;
const file = { type: "file", path: "/repo/src/a.ts" } as const;
const image = {
	type: "image",
	name: "shot.png",
	mimeType: "image/png",
	data: "AA==",
} as const;

const create = (text: string, attachments = [file]) =>
	promptState({ text, attachments: [...attachments] }, [
		promptChips,
		history(),
	]);

// Runs a command the way a key would, and the state it leaves.
const run = (
	state: EditorState,
	command: (target: {
		state: EditorState;
		dispatch: (tr: ReturnType<EditorState["update"]>) => void;
	}) => boolean,
) => {
	let next = state;
	command({ state, dispatch: (tr) => (next = tr.state) });
	return next;
};

describe("prompt chips", () => {
	it("keeps each attachment where it was written", () => {
		const draft = { text: `see ${at} and ${at}`, attachments: [file, image] };
		expect(draftOf(promptState(draft, promptChips))).toEqual(draft);
	});

	it("takes an attachment with its mark, and undo brings both back", () => {
		const state = create(`a${at}b`);
		const deleted = state.update({ changes: { from: 1, to: 2 } }).state;
		expect(draftOf(deleted)).toEqual({ text: "ab", attachments: [] });
		expect(draftOf(run(deleted, undo))).toEqual({
			text: `a${at}b`,
			attachments: [file],
		});
	});

	it("brings an inserted attachment back on redo", () => {
		const state = create("", []);
		const added = state.update(insertAttachments(state, [image])).state;
		const undone = run(added, undo);
		expect(draftOf(undone)).toEqual({ text: "", attachments: [] });
		expect(draftOf(run(undone, redo))).toEqual(draftOf(added));
	});

	it("drops a mark that comes in without an attachment", () => {
		const state = create("", []);
		const pasted = state.update({ changes: { from: 0, insert: `x${at}y` } });
		expect(draftOf(pasted.state)).toEqual({ text: "xy", attachments: [] });
	});

	it("puts an attachment in place of the mention before the cursor", () => {
		const state = create("look at @comp please", []).update({
			selection: EditorSelection.cursor(13),
		}).state;
		const next = state.update(
			insertAttachments(state, [file], mentionAt(state)),
		).state;
		expect(draftOf(next)).toEqual({
			text: `look at ${at} please`,
			attachments: [file],
		});
		expect(next.selection.main.head).toBe(9);
	});

	it("names attachments in plain text", () => {
		expect(plainPrompt(`fix ${at} now`, [file])).toBe("fix a.ts now");
		expect(plainPrompt("work on it", [file])).toBe("work on it");
	});
});
