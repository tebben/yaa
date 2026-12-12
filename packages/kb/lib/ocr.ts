import type { Block } from "@yaa/contracts/kb";
import { block } from "./extract/extracted.ts";
import { extractMarkdown } from "./extract/markdown.ts";
import { extractText } from "./extract/text.ts";

const LOCATION = /<loc_\d+>/g;
const CELL = /<(?:fcel|ecel|lcel|ucel|xcel|ched|rhed|srow)>/g;

// DocTags, Granite Docling's answer, as blocks: each element a block of its
// type, without its location tokens. A table's rows end at `<nl>`, its cells
// start at a cell tag.
export const docTagsBlocks = (source: string): Block[] => {
	const blocks: Block[] = [];
	for (const [, tag = "", inner = ""] of source.matchAll(
		/<([a-z_0-9]+)>([\s\S]*?)<\/\1>/g,
	)) {
		const text = inner.replace(LOCATION, "");
		const heading = /^section_header_level_(\d)$/.exec(tag);
		if (tag === "doctag") {
			blocks.push(...docTagsBlocks(text));
		} else if (tag === "title" || heading !== null) {
			blocks.push(
				block("heading", text.trim(), null, Number(heading?.[1] ?? 1)),
			);
		} else if (tag === "otsl") {
			const rows = text
				.split("<nl>")
				.map((row) =>
					row
						.split(CELL)
						.map((cell) => cell.trim())
						.filter((cell, index) => index > 0 || cell !== "")
						.join(" | "),
				)
				.filter((row) => row !== "");
			blocks.push(block("table", rows.join("\n")));
		} else if (tag === "code") {
			blocks.push(block("code", text.replace(/<_[^>]*_>/g, "").trim()));
		} else if (tag === "list_item") {
			blocks.push(block("list", text.trim()));
		} else if (text.trim() !== "" && !/<[a-z_]+>/.test(text)) {
			blocks.push(block("paragraph", text.trim()));
		}
	}
	return blocks;
};

// What an OCR model read on a page, as blocks.
export const ocrBlocks = (
	output: "markdown" | "text" | "doctags",
	answer: string,
): Block[] => {
	switch (output) {
		case "markdown":
			return extractMarkdown(answer).blocks;
		case "text":
			return extractText(answer).blocks;
		case "doctags":
			return docTagsBlocks(answer);
	}
};

// The character error rate of what was read against what the page says:
// edits (Levenshtein) over the length of the truth, with runs of white space
// counted as one space. The bake-off ranks OCR models by it.
export const characterErrorRate = (read: string, truth: string): number => {
	const a = [...read.replace(/\s+/g, " ").trim()];
	const b = [...truth.replace(/\s+/g, " ").trim()];
	if (b.length === 0) return a.length === 0 ? 0 : 1;
	let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
	for (let i = 1; i <= a.length; i += 1) {
		const current = [i];
		for (let j = 1; j <= b.length; j += 1) {
			const cost = a[i - 1] === b[j - 1] ? 0 : 1;
			current[j] = Math.min(
				(previous[j] ?? 0) + 1,
				(current[j - 1] ?? 0) + 1,
				(previous[j - 1] ?? 0) + cost,
			);
		}
		previous = current;
	}
	return (previous[b.length] ?? 0) / b.length;
};
