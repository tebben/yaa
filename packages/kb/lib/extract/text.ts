import { block, type Extracted } from "./extracted.ts";

// Plain text: paragraphs split at blank lines. A short first line is the
// title.
export const extractText = (source: string): Extracted => {
	const paragraphs = source
		.replace(/\r\n?/g, "\n")
		.split(/\n\s*\n/)
		.map((part) => part.trim())
		.filter((part) => part !== "");
	const first = paragraphs[0];
	const title =
		first !== undefined && !first.includes("\n") && first.length <= 120
			? first
			: null;
	return {
		blocks: paragraphs.map((text) => block("paragraph", text)),
		title,
		pages: null,
		author: null,
		date: null,
		scanned: [],
		tags: [],
		properties: [],
	};
};
