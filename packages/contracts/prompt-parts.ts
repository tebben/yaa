// Where a prompt's attachments sit in its text: the text holds this
// character, the object replacement character, at the place of each, in the
// order of the attachments (docs/spec/05-agents-chat.md, Composer).
export const ATTACHMENT_MARK = "￼";

export type PromptPart<A> =
	| { type: "text"; text: string }
	| { type: "attachment"; attachment: A };

// A prompt as its text and attachments in reading order. Attachments past the
// last mark follow the text, as those of a prompt written without marks do;
// a mark without an attachment is left out.
export const promptParts = <A>(
	text: string,
	attachments: readonly A[],
): PromptPart<A>[] => {
	const parts: PromptPart<A>[] = [];
	const addText = (piece: string) => {
		if (piece === "") return;
		const last = parts.at(-1);
		if (last?.type === "text") last.text += piece;
		else parts.push({ type: "text", text: piece });
	};
	const pieces = text.split(ATTACHMENT_MARK);
	let next = 0;
	for (const [index, piece] of pieces.entries()) {
		addText(piece);
		const attachment = attachments[next];
		if (index < pieces.length - 1 && attachment !== undefined) {
			parts.push({ type: "attachment", attachment });
			next++;
		}
	}
	for (const attachment of attachments.slice(next)) {
		parts.push({ type: "attachment", attachment });
	}
	return parts;
};
