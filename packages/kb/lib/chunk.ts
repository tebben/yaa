import type { Block } from "@yaa/contracts/kb";

export type Chunk = {
	headingPath: string[];
	text: string;
	pageFrom: number | null;
	pageTo: number | null;
};

// About 300 to 500 tokens, at roughly four characters a token
// (docs/spec/16-knowledge-base.md, Ingest).
export const TARGET_CHARS = 1600;
export const MAX_CHARS = 2400;

// Splits a block too long for one chunk at sentence ends, or at spaces when a
// sentence is too long too. Tables and code are split only at lines.
const pieces = (block: Block): string[] => {
	if (block.text.length <= MAX_CHARS) return [block.text];
	const units =
		block.type === "table" || block.type === "code"
			? block.text.split("\n").map((line) => `${line}\n`)
			: (block.text.match(/[^.!?]+[.!?]+\s*|[^.!?]+$/g) ?? [block.text]);
	const out: string[] = [];
	let current = "";
	for (const unit of units.flatMap((u) =>
		u.length > MAX_CHARS ? (u.match(/.{1,2000}(\s|$)/gs) ?? [u]) : [u],
	)) {
		if (current.length + unit.length > TARGET_CHARS && current !== "") {
			out.push(current.trim());
			current = "";
		}
		current += unit;
	}
	if (current.trim() !== "") out.push(current.trim());
	return out;
};

// Chunks along the structure: a heading ends the chunk before it, tables
// and code blocks stay whole where they fit, and each chunk keeps the path
// of headings it sits under.
export const chunkBlocks = (blocks: readonly Block[]): Chunk[] => {
	const chunks: Chunk[] = [];
	const path: { level: number; text: string }[] = [];
	let parts: string[] = [];
	let size = 0;
	let pageFrom: number | null = null;
	let pageTo: number | null = null;
	const flush = () => {
		if (parts.length > 0) {
			chunks.push({
				headingPath: path.map((h) => h.text),
				text: parts.join("\n\n"),
				pageFrom,
				pageTo,
			});
		}
		parts = [];
		size = 0;
		pageFrom = null;
		pageTo = null;
	};
	for (const block of blocks) {
		if (block.type === "heading") {
			flush();
			while ((path.at(-1)?.level ?? 0) >= block.level && path.length > 0) {
				path.pop();
			}
			path.push({ level: block.level, text: block.text });
			continue;
		}
		const whole = block.type === "table" || block.type === "code";
		for (const piece of pieces(block)) {
			const over = size + piece.length > (whole ? MAX_CHARS : TARGET_CHARS);
			if (over && parts.length > 0) flush();
			parts.push(piece);
			size += piece.length;
			pageFrom ??= block.page;
			pageTo = block.page ?? pageTo;
		}
	}
	flush();
	return chunks;
};

// What is indexed and later embedded before a chunk's text: its document's
// title, its heading path and, each on a line of its own, the document's
// summary and the properties its file gives, such as a note's place.
export const contextHeader = (
	title: string,
	headingPath: readonly string[],
	summary: string | null,
	properties: readonly (readonly [string, string])[],
) =>
	[
		[title, ...headingPath].join(" › "),
		summary,
		properties.map(([key, value]) => `${key}: ${value}`).join(" · ") || null,
	]
		.filter((line) => line !== null)
		.join("\n");
