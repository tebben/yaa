import { parse } from "yaml";

// What a Markdown file's front matter says of it, as Obsidian and most
// static site tools write it: its title, tags, date and every other key as
// a property, each value as text.
export type FrontMatter = {
	title: string | null;
	tags: string[];
	date: number | null;
	properties: [string, string][];
};

const FENCE = /^---\n([\s\S]*?)\n---(?:\n|$)/;
// Keys that are not properties: what the KB keeps in its own fields.
const OWN = new Set(["title", "tags", "tag", "date", "created", "aliases"]);
// An inline tag: `#` after a space or the line's start, then a letter, then
// letters, digits, `_`, `-` or `/`, as Obsidian reads them.
const INLINE_TAG = /(?:^|\s)#(\p{L}[\p{L}\p{N}_/-]*)/gu;

const asText = (value: unknown): string | null => {
	if (value === null || value === undefined) return null;
	if (value instanceof Date) return value.toISOString().slice(0, 10);
	if (Array.isArray(value)) {
		const items = value.map(asText).filter((item) => item !== null);
		return items.length === 0 ? null : items.join(", ");
	}
	if (typeof value === "object") return JSON.stringify(value);
	const text = String(value).trim();
	return text === "" ? null : text;
};

const asList = (value: unknown): string[] =>
	(Array.isArray(value)
		? value
		: typeof value === "string"
			? value.split(/[,\s]+/)
			: []
	)
		.map((item) => asText(item)?.replace(/^#/, "") ?? "")
		.filter((item) => item !== "");

const asDate = (value: unknown): number | null => {
	if (value instanceof Date) return value.getTime();
	if (typeof value !== "string") return null;
	const at = Date.parse(value.trim());
	return Number.isNaN(at) ? null : at;
};

// Splits a note into its front matter and the rest; a block that is not
// YAML of keys is left in the text.
export const splitFrontMatter = (
	text: string,
): { front: FrontMatter | null; body: string } => {
	const fenced = FENCE.exec(text);
	if (fenced === null) return { front: null, body: text };
	let data: unknown;
	try {
		data = parse(fenced[1] ?? "");
	} catch {
		return { front: null, body: text };
	}
	const body = text.slice(fenced[0].length);
	if (data === null || typeof data !== "object" || Array.isArray(data)) {
		return { front: null, body };
	}
	const keys = data as Record<string, unknown>;
	const properties: [string, string][] = [];
	for (const [key, value] of Object.entries(keys)) {
		if (OWN.has(key.toLowerCase())) continue;
		const shown = asText(value);
		if (shown !== null) properties.push([key, shown]);
	}
	return {
		front: {
			title: asText(keys["title"]),
			tags: asList(keys["tags"] ?? keys["tag"]),
			date: asDate(keys["date"]) ?? asDate(keys["created"]),
			properties,
		},
		body,
	};
};

// The inline tags of a text, outside code, in their first order.
export const inlineTags = (text: string): string[] => {
	const outside = text.replace(/```[\s\S]*?```|`[^`\n]*`/g, " ");
	return [
		...new Set([...outside.matchAll(INLINE_TAG)].map((m) => m[1] ?? "")),
	].filter((tag) => tag !== "" && !/^\d+$/.test(tag));
};

// `[[Page]]`, `[[Page|label]]` and `![[Page]]` as the text a reader sees.
export const plainWikilinks = (text: string): string =>
	text.replace(/!?\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, page, label) =>
		String(label ?? page).trim(),
	);
