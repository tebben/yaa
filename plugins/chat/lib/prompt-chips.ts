import { invertedEffects } from "@codemirror/commands";
import {
	EditorState,
	type Extension,
	MapMode,
	RangeSet,
	RangeValue,
	StateEffect,
	StateField,
	Transaction,
	type TransactionSpec,
} from "@codemirror/state";
import {
	type PromptAttachment,
	promptAttachment,
} from "@yaa/contracts/agent-events";
import { ATTACHMENT_MARK, promptParts } from "@yaa/contracts/prompt-parts";
import { z } from "zod";
import { mentionQuery } from "./suggestions.ts";

// A prompt as it is written and sent: the text, with a mark where each
// attachment sits, and the attachments in that order.
export type Draft = { text: string; attachments: PromptAttachment[] };

export const draftSchema = z.object({
	text: z.string(),
	attachments: z.array(promptAttachment),
});

// An attachment in the prompt's text, on the one mark it stands for. Text
// typed on either side of it stays out of it.
class Chip extends RangeValue {
	override startSide = 1;
	override endSide = -1;
	readonly attachment: PromptAttachment;
	constructor(attachment: PromptAttachment) {
		super();
		this.attachment = attachment;
	}
	override eq(other: RangeValue) {
		return other instanceof Chip && other.attachment === this.attachment;
	}
}

// Puts a chip on the mark at `at`, in the document after the transaction's
// changes.
const addChip = StateEffect.define<{
	at: number;
	attachment: PromptAttachment;
}>({
	map: ({ at, attachment }, changes) => {
		const mapped = changes.mapPos(at, 1, MapMode.TrackAfter);
		return mapped === null ? undefined : { at: mapped, attachment };
	},
});

const addedChips = (tr: Transaction) =>
	tr.effects.flatMap((effect) => (effect.is(addChip) ? [effect.value] : []));

export const chipField = StateField.define<RangeSet<Chip>>({
	create: () => RangeSet.empty,
	update(chips, tr) {
		return chips.map(tr.changes).update({
			add: addedChips(tr).map(({ at, attachment }) =>
				new Chip(attachment).range(at, at + 1),
			),
			sort: true,
			// A chip whose mark was deleted goes with it.
			filter: (from, to) => to - from === 1,
		});
	},
});

// Undo brings a deleted chip back with its mark, and so redo after an undo
// that took one out.
const restoreDeleted = invertedEffects.of((tr) => {
	const restored: StateEffect<unknown>[] = [];
	const { startState } = tr;
	startState
		.field(chipField)
		.between(0, startState.doc.length, (at, _to, chip) => {
			if (tr.changes.mapPos(at, 1, MapMode.TrackAfter) === null) {
				restored.push(addChip.of({ at, attachment: chip.attachment }));
			}
		});
	return restored;
});

// A mark that comes in without its chip, as in text pasted from elsewhere or
// dragged, is taken out, so every mark in the text is an attachment.
const dropBareMarks = EditorState.transactionFilter.of((tr) => {
	if (!tr.docChanged) return tr;
	const chipped = new Set(addedChips(tr).map(({ at }) => at));
	const bare: { from: number; to: number }[] = [];
	tr.changes.iterChanges((_fromA, _toA, fromB, _toB, inserted) => {
		const text = inserted.toString();
		let at = text.indexOf(ATTACHMENT_MARK);
		while (at >= 0) {
			if (!chipped.has(fromB + at)) {
				bare.push({ from: fromB + at, to: fromB + at + 1 });
			}
			at = text.indexOf(ATTACHMENT_MARK, at + 1);
		}
	});
	return bare.length === 0 ? tr : [tr, { changes: bare, sequential: true }];
});

// The chips of a prompt being written, as state: the view draws them.
export const promptChips: Extension = [
	chipField,
	restoreDeleted,
	dropBareMarks,
];

// The part of the prompt from `from` to `to`, as a draft.
export const draftBetween = (
	state: EditorState,
	from: number,
	to: number,
): Draft => {
	const attachments: PromptAttachment[] = [];
	state.field(chipField).between(from, to, (at, end, chip) => {
		if (at >= from && end <= to) attachments.push(chip.attachment);
	});
	return { text: state.sliceDoc(from, to), attachments };
};

export const draftOf = (state: EditorState) =>
	draftBetween(state, 0, state.doc.length);

// The draft with a mark for each of its attachments, where it shows them: a
// draft written elsewhere, such as by a plugin, may leave some out.
export const markedDraft = ({ text, attachments }: Draft): Draft => {
	const parts = promptParts(text, attachments);
	return {
		text: parts
			.map((part) => (part.type === "text" ? part.text : ATTACHMENT_MARK))
			.join(""),
		attachments: parts.flatMap((part) =>
			part.type === "attachment" ? [part.attachment] : [],
		),
	};
};

// Puts a draft, chips and all, in place of `from` to `to`, with the cursor
// after it.
export const insertDraft = (
	draft: Draft,
	from: number,
	to = from,
): TransactionSpec => {
	const { text, attachments } = markedDraft(draft);
	const effects: StateEffect<unknown>[] = [];
	let at = text.indexOf(ATTACHMENT_MARK);
	for (const attachment of attachments) {
		effects.push(addChip.of({ at: from + at, attachment }));
		at = text.indexOf(ATTACHMENT_MARK, at + 1);
	}
	return {
		changes: { from, to, insert: text },
		effects,
		selection: { anchor: from + text.length },
	};
};

// A prompt being written, from its draft, with the cursor at its end and
// nothing to undo.
export const promptState = (draft: Draft, extensions: Extension) => {
	const empty = EditorState.create({ extensions });
	return empty.update({
		...insertDraft(draft, 0),
		annotations: Transaction.addToHistory.of(false),
	}).state;
};

// The `@` mention typed just before the cursor.
export const mentionAt = (state: EditorState) => {
	const { empty, head } = state.selection.main;
	if (!empty) return undefined;
	const line = state.doc.lineAt(head);
	const query = mentionQuery(state.sliceDoc(line.from, head));
	return query === undefined
		? undefined
		: { from: head - query.length - 1, to: head, query };
};

// Attachments in place of `from` to `to`, by default the selection, with a
// space after them to go on typing.
export const insertAttachments = (
	state: EditorState,
	attachments: readonly PromptAttachment[],
	{ from, to }: { from: number; to: number } = state.selection.main,
): TransactionSpec => {
	const spaced = /^\s/.test(state.sliceDoc(to, to + 1));
	return {
		...insertDraft(
			{
				text: `${ATTACHMENT_MARK.repeat(attachments.length)}${spaced ? "" : " "}`,
				attachments: [...attachments],
			},
			from,
			to,
		),
		scrollIntoView: true,
		userEvent: "input",
	};
};
