import type { Block } from "@yaa/contracts/kb";
import { block, type Extracted } from "./extracted.ts";

const ENTITIES: Record<string, string> = {
	amp: "&",
	lt: "<",
	gt: ">",
	quot: '"',
	apos: "'",
	nbsp: " ",
};

const decode = (text: string): string =>
	text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, name: string) => {
		if (name.startsWith("#x") || name.startsWith("#X")) {
			return String.fromCodePoint(Number.parseInt(name.slice(2), 16));
		}
		if (name.startsWith("#")) {
			return String.fromCodePoint(Number.parseInt(name.slice(1), 10));
		}
		return ENTITIES[name.toLowerCase()] ?? whole;
	});

const squash = (text: string): string => text.replace(/\s+/g, " ").trim();

// The tags that start a block of their own, and its type.
const BLOCK_TAGS: Record<string, Block["type"]> = {
	p: "paragraph",
	div: "paragraph",
	li: "list",
	pre: "code",
	tr: "table",
	figcaption: "figure",
	blockquote: "paragraph",
	dt: "paragraph",
	dd: "paragraph",
};

const TAG = /<(\/?)([a-z][a-z0-9]*)\b[^>]*>/gi;

// HTML by its tags, without a DOM: headings, paragraphs, list items, code
// and table rows. Scripts, styles, comments and the doctype are left out.
export const extractHtml = (source: string): Extracted => {
	const title = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(source)?.[1];
	const body = source
		.replace(/<!--[\s\S]*?-->|<![a-z][^>]*>|<\?[\s\S]*?\?>/gi, "")
		.replace(/<(script|style|noscript|head|template)\b[\s\S]*?<\/\1>/gi, "");
	const blocks: Block[] = [];
	let type: Block["type"] = "paragraph";
	let level = 0;
	let text = "";
	let rows: string[] = [];
	const flush = () => {
		const content =
			type === "code" ? decode(text).trim() : squash(decode(text));
		if (content !== "") blocks.push(block(type, content, null, level));
		text = "";
		type = "paragraph";
		level = 0;
	};
	let at = 0;
	for (const match of body.matchAll(TAG)) {
		text += body.slice(at, match.index);
		at = match.index + match[0].length;
		const closing = match[1] === "/";
		const tag = (match[2] ?? "").toLowerCase();
		const heading = /^h([1-6])$/.exec(tag);
		if (tag === "table") {
			flush();
			if (closing && rows.length > 0) {
				blocks.push(block("table", rows.join("\n")));
				rows = [];
			}
		} else if (tag === "tr") {
			if (closing) {
				const row = squash(decode(text)).replace(/\s*\|$/, "");
				if (row !== "") rows.push(row);
				text = "";
			} else text = "";
		} else if (tag === "td" || tag === "th") {
			if (closing) text += " | ";
		} else if (heading !== null) {
			flush();
			if (!closing) {
				type = "heading";
				level = Number(heading[1]);
			}
		} else if (tag === "br") {
			text += "\n";
		} else {
			const opens = BLOCK_TAGS[tag];
			if (opens !== undefined) {
				flush();
				if (!closing) type = opens;
			}
		}
	}
	text += body.slice(at);
	flush();
	const named = title === undefined ? "" : squash(decode(title));
	return {
		blocks,
		title:
			named !== ""
				? named
				: (blocks.find((b) => b.type === "heading")?.text ?? null),
		pages: null,
		author: null,
		date: null,
		scanned: [],
		tags: [],
		properties: [],
	};
};
