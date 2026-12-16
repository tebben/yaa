import { extname } from "node:path";
import type { ExtractedFile, KbContributions } from "@yaa/contracts/kb";
import type { Extracted } from "./extract/extracted.ts";
import { unfenced } from "./model-engine.ts";
import type { PageReader } from "./models/models.ts";
import { ocrBlocks } from "./ocr.ts";

// What plugins do for the KB, through core (docs/spec/16-knowledge-base.md,
// Agents and plugins): their extractors read formats the KB does not, and
// their OCR engines read scanned pages, as Markdown.
export type Plugins = {
	extract(
		extractor: string,
		name: string,
		bytes: Uint8Array,
	): Promise<ExtractedFile>;
	ocr(engine: string, space: string, png: Uint8Array): Promise<string>;
};

// The extensions plugins' extractors read.
export const pluginExtensions = (contributions: KbContributions) =>
	new Set(contributions.extractors.flatMap(({ extensions }) => extensions));

// Reads a file with the extractor of the first plugin that reads its
// extension.
export const extractWithPlugin = async (
	plugins: Plugins,
	contributions: KbContributions,
	name: string,
	bytes: Uint8Array,
): Promise<Extracted> => {
	const extension = extname(name).toLowerCase();
	const extractor = contributions.extractors.find(({ extensions }) =>
		extensions.includes(extension),
	);
	if (extractor === undefined) {
		throw new Error(`No plugin reads ${extension} files now`);
	}
	return {
		...(await plugins.extract(extractor.id, name, bytes)),
		scanned: [],
		tags: [],
		properties: [],
	};
};

export const pluginReader = (
	plugins: Plugins,
	engine: KbContributions["ocrEngines"][number],
	space: string,
): PageReader => ({
	model: engine.id,
	name: engine.title,
	read: async (png) =>
		ocrBlocks("markdown", unfenced(await plugins.ocr(engine.id, space, png))),
});
