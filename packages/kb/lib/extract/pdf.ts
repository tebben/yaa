import type { Block } from "@yaa/contracts/kb";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { block, type Extracted } from "./extracted.ts";

type Line = { page: number; y: number; size: number; text: string };

// A line is a heading when its type is this much larger than the body's.
const HEADING_RATIO = 1.15;
const MAX_HEADING_LENGTH = 160;

const parseDate = (value: unknown): number | null => {
	// PDF dates: D:YYYYMMDDHHmmSS...
	const match =
		typeof value === "string" ? /^D:(\d{4})(\d{2})?(\d{2})?/.exec(value) : null;
	if (match === null) return null;
	return Date.UTC(
		Number(match[1]),
		Number(match[2] ?? "1") - 1,
		Number(match[3] ?? "1"),
	);
};

const text = (value: unknown): string | null =>
	typeof value === "string" && value.trim() !== "" ? value.trim() : null;

// The body's size: the size most characters are set in.
const bodySize = (lines: readonly Line[]): number => {
	const counts = new Map<number, number>();
	for (const line of lines) {
		counts.set(line.size, (counts.get(line.size) ?? 0) + line.text.length);
	}
	let best = 0;
	let most = -1;
	for (const [size, count] of counts) {
		if (count > most) {
			best = size;
			most = count;
		}
	}
	return best;
};

// Lines into blocks: larger short lines are headings, levelled by size; the
// rest join into paragraphs until the gap or the size changes.
export const linesToBlocks = (lines: readonly Line[]): Block[] => {
	const body = bodySize(lines);
	const isHeading = (line: Line) =>
		line.size >= body * HEADING_RATIO && line.text.length <= MAX_HEADING_LENGTH;
	const headingSizes = [
		...new Set(lines.filter(isHeading).map((line) => line.size)),
	].sort((a, b) => b - a);
	const blocks: Block[] = [];
	let previous: Line | undefined;
	for (const line of lines) {
		if (isHeading(line)) {
			const level = Math.min(headingSizes.indexOf(line.size) + 1, 6);
			const last = blocks.at(-1);
			// A heading set on two lines.
			if (
				last?.type === "heading" &&
				last.level === level &&
				previous !== undefined &&
				previous.page === line.page &&
				previous.y - line.y <= line.size * 1.6
			) {
				last.text = `${last.text} ${line.text}`;
			} else blocks.push(block("heading", line.text, line.page, level));
		} else {
			const last = blocks.at(-1);
			const joins =
				last?.type === "paragraph" &&
				previous !== undefined &&
				!isHeading(previous) &&
				previous.page === line.page &&
				Math.abs(previous.size - line.size) < 0.5 &&
				previous.y - line.y <= line.size * 1.8;
			if (joins && last !== undefined) {
				last.text = last.text.endsWith("-")
					? `${last.text.slice(0, -1)}${line.text}`
					: `${last.text} ${line.text}`;
			} else blocks.push(block("paragraph", line.text, line.page));
		}
		previous = line;
	}
	return blocks;
};

// A PDF's text layer with pdf.js: items on one baseline make a line. Pages
// without text are counted; OCR reads them from K2.
export const extractPdf = async (
	data: Uint8Array,
): Promise<Extracted & { emptyPages: number }> => {
	const task = getDocument({ data, useSystemFonts: false, verbosity: 0 });
	const pdf = await task.promise;
	try {
		const lines: Line[] = [];
		let emptyPages = 0;
		for (let number = 1; number <= pdf.numPages; number += 1) {
			const page = await pdf.getPage(number);
			const content = await page.getTextContent();
			let current: Line | undefined;
			let found = false;
			for (const item of content.items) {
				if (!("str" in item)) continue;
				const y = item.transform[5] ?? 0;
				const size = Math.round((item.height || 0) * 2) / 2;
				if (item.str.trim() !== "") found = true;
				if (current !== undefined && Math.abs(current.y - y) < 2) {
					current.text += item.str;
					current.size = Math.max(current.size, size);
				} else {
					if (current !== undefined && current.text.trim() !== "") {
						lines.push(current);
					}
					current = { page: number, y, size, text: item.str };
				}
				if (item.hasEOL && current !== undefined) {
					if (current.text.trim() !== "") lines.push(current);
					current = undefined;
				}
			}
			if (current !== undefined && current.text.trim() !== "") {
				lines.push(current);
			}
			if (!found) emptyPages += 1;
			page.cleanup();
		}
		for (const line of lines) line.text = line.text.replace(/\s+/g, " ").trim();
		const { info } = await pdf.getMetadata();
		const meta: Record<string, unknown> =
			typeof info === "object" && info !== null ? { ...info } : {};
		const blocks = linesToBlocks(lines);
		const named = text(meta["Title"]);
		return {
			blocks,
			title:
				named !== null && named.toLowerCase() !== "untitled"
					? named
					: (blocks.find((b) => b.type === "heading")?.text ?? null),
			pages: pdf.numPages,
			author: text(meta["Author"]),
			date: parseDate(meta["CreationDate"]),
			emptyPages,
		};
	} finally {
		await task.destroy();
	}
};
