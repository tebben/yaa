import { ATTACHMENT_MARK } from "@yaa/contracts/prompt-parts";
import { attachmentLabel, type ChipAttachment } from "./attachment-label.ts";

// A prompt's text as words alone, each attachment it places named as its chip
// names it, for a title, a line or the clipboard.
export const plainPrompt = (
	text: string,
	attachments: readonly ChipAttachment[],
): string => {
	let next = 0;
	return text.replaceAll(ATTACHMENT_MARK, () => {
		const attachment = attachments[next++];
		return attachment === undefined ? "" : attachmentLabel(attachment).name;
	});
};
