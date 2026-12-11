import { basename } from "node:path";
import { pathToFileURL } from "node:url";
import type { ContentBlock } from "@agentclientprotocol/sdk/unstable";
import type { AgentEvent, PromptAttachment } from "@yaa/contracts/agent-events";
import { issueText } from "@yaa/contracts/issue-tracker";
import { promptParts } from "@yaa/contracts/prompt-parts";

type Sent = Extract<AgentEvent, { type: "prompt" }>["attachments"][number];

// An attachment as ACP's content block, and as the prompt event keeps it.
const attachmentContent = (
	attachment: PromptAttachment,
	images: boolean,
): { block: ContentBlock; sent: Sent } => {
	if (attachment.type === "file") {
		return {
			block: {
				type: "resource_link",
				name: basename(attachment.path),
				uri: pathToFileURL(attachment.path).href,
			},
			sent: attachment,
		};
	}
	if (attachment.type === "issue") {
		const { key, title, url } = attachment;
		return {
			block: { type: "text", text: issueText(attachment) },
			sent: { type: "issue", key, title, url },
		};
	}
	if (!images) throw new Error("This agent takes no images");
	const { name, mimeType, data } = attachment;
	return {
		block: { type: "image", mimeType, data },
		sent: { type: "image", name },
	};
};

// A prompt as ACP's content blocks, each attachment where the text places it,
// and its attachments as the prompt event keeps them, without an image's data
// or an issue's description. Every agent takes text and links to files;
// images only when it says so.
export const promptContent = (
	text: string,
	attachments: readonly PromptAttachment[],
	{ images }: { images: boolean },
): { blocks: ContentBlock[]; sent: Sent[] } => {
	const blocks: ContentBlock[] = [];
	const sent: Sent[] = [];
	for (const part of promptParts(text, attachments)) {
		if (part.type === "text") {
			blocks.push({ type: "text", text: part.text });
			continue;
		}
		const content = attachmentContent(part.attachment, images);
		blocks.push(content.block);
		sent.push(content.sent);
	}
	if (blocks.length === 0) throw new Error("The prompt is empty");
	return { blocks, sent };
};
