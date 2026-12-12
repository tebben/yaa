import type { Block } from "@yaa/contracts/kb";

// What an extractor reads from a file: its structure as blocks, what the
// file itself says about its title, pages, author and date, and the pages
// with no text, which OCR reads.
export type Extracted = {
	blocks: Block[];
	title: string | null;
	pages: number | null;
	author: string | null;
	date: number | null;
	scanned: number[];
};

export const block = (
	type: Block["type"],
	text: string,
	page: number | null = null,
	level = 0,
): Block => ({ type, text, level, page });
