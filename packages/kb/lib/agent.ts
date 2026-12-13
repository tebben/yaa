import { AGENT_ENGINE, type Block } from "@yaa/contracts/kb";
import { describePrompt, parseDescription } from "./enrich.ts";
import type { Describer, PageReader } from "./models/models.ts";
import { ocrBlocks } from "./ocr.ts";

// The user's agent, which core runs as a one-shot on the model picked in
// Settings under Generated text, and only for a space that allows agents
// (docs/spec/16-knowledge-base.md, Ingest).
export type Agent = {
	complete(
		space: string,
		prompt: string,
		images: readonly Uint8Array[],
	): Promise<string>;
};

const NAME = "your agent";

export const AGENT_OCR_PROMPT =
	"Transcribe the text of the page in the image as Markdown, in reading order: headings as headings, lists as lists and tables as Markdown tables. Keep the page's own language and spelling, and leave out nothing and add nothing. Reply with the Markdown only.";

// A reply's text without a code fence around it.
export const unfenced = (reply: string): string => {
	const fenced = /^\s*```[\w-]*\n([\s\S]*?)\n```\s*$/.exec(reply);
	return fenced?.[1] ?? reply;
};

export const agentReader = (agent: Agent, space: string): PageReader => ({
	model: AGENT_ENGINE,
	name: NAME,
	read: async (png): Promise<Block[]> =>
		ocrBlocks(
			"markdown",
			unfenced(await agent.complete(space, AGENT_OCR_PROMPT, [png])),
		),
});

export const agentDescriber = (agent: Agent, space: string): Describer => ({
	model: AGENT_ENGINE,
	name: NAME,
	describe: async (blocks, vocabulary) =>
		parseDescription(
			await agent.complete(
				space,
				`${describePrompt(blocks, vocabulary)}\n\nReply with the JSON object only.`,
				[],
			),
		),
});
