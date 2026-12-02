export type ChipAttachment =
	| { type: "file"; path: string }
	| { type: "image"; name: string }
	| { type: "issue"; key: string; title: string };

// What a chip says of an attachment: its short name, and the longer text for
// resting the pointer on it.
export const attachmentLabel = (
	attachment: ChipAttachment,
): { name: string; title: string } => {
	if (attachment.type === "file") {
		return {
			name: attachment.path.split("/").at(-1) ?? attachment.path,
			title: attachment.path,
		};
	}
	if (attachment.type === "issue") {
		return {
			name: attachment.key,
			title: `${attachment.key}: ${attachment.title}`,
		};
	}
	return { name: attachment.name, title: attachment.name };
};
