import type { Block } from "@yaa/contracts/kb";
import { block, type Extracted } from "./extracted.ts";
import {
	inlineTags,
	plainWikilinks,
	splitFrontMatter,
} from "./front-matter.ts";

const HEADING = /^(#{1,6})\s+(.*?)\s*#*\s*$/;
const FENCE = /^\s*(```|~~~)/;
const LIST_ITEM = /^\s*([-*+]|\d+[.)])\s+/;
const TABLE_ROW = /^\s*\|/;
// A table's line under its header row, such as `|---|:--:|`.
const TABLE_RULE = /^\s*\|?[\s:|-]+\|?\s*$/;

// Markdown by its lines: ATX headings, fenced code, tables, lists and
// paragraphs. Front matter is left out of the text: its title, tags, date
// and other keys become the document's. Inline tags join the tags, and
// wikilinks read as their text.
export const extractMarkdown = (source: string): Extracted => {
	const { front, body } = splitFrontMatter(source.replace(/\r\n?/g, "\n"));
	const text = plainWikilinks(body);
	let title = front?.title ?? null;
	const blocks: Block[] = [];
	let run: { type: Block["type"]; lines: string[] } | undefined;
	const flush = () => {
		if (run !== undefined && run.lines.join("").trim() !== "") {
			const lines = run.type === "table" ? tableRows(run.lines) : run.lines;
			blocks.push(block(run.type, lines.join("\n").trim()));
		}
		run = undefined;
	};
	let fence: string | undefined;
	for (const line of text.split("\n")) {
		if (fence !== undefined) {
			if (line.trim().startsWith(fence)) {
				fence = undefined;
				flush();
			} else run?.lines.push(line);
			continue;
		}
		const opened = FENCE.exec(line);
		if (opened !== null) {
			flush();
			fence = opened[1];
			run = { type: "code", lines: [] };
			continue;
		}
		const heading = HEADING.exec(line);
		if (heading !== null) {
			flush();
			blocks.push(
				block("heading", heading[2] ?? "", null, heading[1]?.length ?? 1),
			);
			continue;
		}
		if (line.trim() === "") {
			flush();
			continue;
		}
		const type: Block["type"] = TABLE_ROW.test(line)
			? "table"
			: LIST_ITEM.test(line)
				? "list"
				: (run?.type ?? "paragraph");
		if (run !== undefined && run.type !== type && run.type !== "list") flush();
		run ??= { type, lines: [] };
		run.lines.push(line);
	}
	flush();
	title ??= blocks.find((b) => b.type === "heading")?.text ?? null;
	return {
		blocks,
		title,
		pages: null,
		author: null,
		date: front?.date ?? null,
		scanned: [],
		tags: [...new Set([...(front?.tags ?? []), ...inlineTags(text)])],
		properties: front?.properties ?? [],
	};
};

// A table's rows as HTML's are kept: cells joined by " | ", without the outer
// pipes or the rule under the header.
const tableRows = (lines: readonly string[]): string[] =>
	lines
		.filter((line) => !TABLE_RULE.test(line))
		.map((line) =>
			line
				.trim()
				.replace(/^\|/, "")
				.replace(/\|$/, "")
				.split("|")
				.map((cell) => cell.trim())
				.join(" | "),
		);
