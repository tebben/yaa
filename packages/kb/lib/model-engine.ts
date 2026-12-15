import type { Block } from "@yaa/contracts/kb";
import type { ModelChoice } from "@yaa/contracts/settings";
import { describePrompt, parseDescription } from "./enrich.ts";
import type { Describer, PageReader } from "./models/models.ts";
import { ocrBlocks } from "./ocr.ts";

// An agent's or a model server's model, which core runs as a one-shot, and
// only for a space it may read (docs/spec/16-knowledge-base.md, Ingest).
export type ModelCalls = {
	complete(
		space: string,
		model: ModelChoice,
		prompt: string,
		images: readonly Uint8Array[],
	): Promise<string>;
};

// The model a space picked: its engine text, and its name in the history.
export type PickedModel = { engine: string; choice: ModelChoice; name: string };

export const MODEL_OCR_PROMPT =
	"Transcribe the text of the page in the image as Markdown, in reading order: headings as headings, lists as lists and tables as Markdown tables. Keep the page's own language and spelling, and leave out nothing and add nothing. Reply with the Markdown only.";

// A reply's text without a code fence around it.
export const unfenced = (reply: string): string => {
	const fenced = /^\s*```[\w-]*\n([\s\S]*?)\n```\s*$/.exec(reply);
	return fenced?.[1] ?? reply;
};

export const modelReader = (
	calls: ModelCalls,
	space: string,
	{ engine, choice, name }: PickedModel,
): PageReader => ({
	model: engine,
	name,
	read: async (png): Promise<Block[]> =>
		ocrBlocks(
			"markdown",
			unfenced(await calls.complete(space, choice, MODEL_OCR_PROMPT, [png])),
		),
});

export const modelDescriber = (
	calls: ModelCalls,
	space: string,
	{ engine, choice, name }: PickedModel,
): Describer => ({
	model: engine,
	name,
	describe: async (blocks, tagging) =>
		parseDescription(
			await calls.complete(
				space,
				choice,
				`${describePrompt(blocks, tagging)}\n\nReply with the JSON object only.`,
				[],
			),
		),
});
