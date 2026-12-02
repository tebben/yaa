import * as z from "zod";

// Jira Cloud writes descriptions and comments as Atlassian Document Format, a
// tree of nodes. The panels read markdown, so it is converted here, once, and
// never back: yaa only reads descriptions, and comments go out as plain text.

const mark = z.object({
	type: z.string(),
	attrs: z.record(z.string(), z.unknown()).optional(),
});

const node = z.object({
	type: z.string(),
	text: z.string().optional(),
	attrs: z.record(z.string(), z.unknown()).optional(),
	marks: z.array(mark).optional(),
	content: z.array(z.unknown()).optional(),
});

type Mark = z.infer<typeof mark>;
type Node = z.infer<typeof node>;

const str = (value: unknown): string | undefined =>
	typeof value === "string" ? value : undefined;

const childrenOf = ({ content }: Node): Node[] =>
	(content ?? []).flatMap((child) => {
		const parsed = node.safeParse(child);
		return parsed.success ? [parsed.data] : [];
	});

const withMark = (text: string, { type, attrs }: Mark): string => {
	switch (type) {
		case "code":
			return `\`${text}\``;
		case "strong":
			return `**${text}**`;
		case "em":
			return `*${text}*`;
		case "strike":
			return `~~${text}~~`;
		case "link": {
			const href = str(attrs?.["href"]);
			return href === undefined ? text : `[${text}](${href})`;
		}
		default:
			return text;
	}
};

const inline = (item: Node): string => {
	const { type, text, attrs, marks } = item;
	switch (type) {
		case "text":
			return (marks ?? []).reduce(withMark, text ?? "");
		case "hardBreak":
			return "  \n";
		case "mention":
			return str(attrs?.["text"]) ?? "@user";
		case "emoji":
			return str(attrs?.["text"]) ?? str(attrs?.["shortName"]) ?? "";
		case "inlineCard":
			return str(attrs?.["url"]) ?? "";
		case "status":
			return `[${str(attrs?.["text"]) ?? ""}]`;
		case "media":
		case "mediaInline":
			return "[attachment]";
		default:
			return childrenOf(item).map(inline).join("");
	}
};

const quoted = (text: string): string =>
	text
		.split("\n")
		.map((line) => `> ${line}`.trimEnd())
		.join("\n");

const listItems = (list: Node, ordered: boolean): string => {
	const first =
		typeof list.attrs?.["order"] === "number" ? list.attrs["order"] : 1;
	return childrenOf(list)
		.map((item, index) => {
			const bullet = ordered ? `${first + index}. ` : "- ";
			// A tight list: an item's paragraph and its nested list touch.
			const [head = "", ...rest] = childrenOf(item)
				.map(block)
				.filter((text) => text.trim() !== "")
				.join("\n")
				.split("\n");
			const indent = " ".repeat(bullet.length);
			return [
				bullet + head,
				...rest.map((line) => (line === "" ? line : indent + line)),
			].join("\n");
		})
		.join("\n");
};

const table = (rows: Node[]): string => {
	const cells = rows.map((row) =>
		childrenOf(row).map((cell) =>
			blocks(childrenOf(cell)).replace(/\s*\n+\s*/g, " "),
		),
	);
	const [head = [], ...body] = cells;
	return [
		`| ${head.join(" | ")} |`,
		`| ${head.map(() => "---").join(" | ")} |`,
		...body.map((row) => `| ${row.join(" | ")} |`),
	].join("\n");
};

const block = (item: Node): string => {
	const { type, attrs } = item;
	switch (type) {
		case "paragraph":
			return childrenOf(item).map(inline).join("");
		case "heading": {
			const level = typeof attrs?.["level"] === "number" ? attrs["level"] : 1;
			return `${"#".repeat(Math.min(Math.max(level, 1), 6))} ${childrenOf(item).map(inline).join("")}`;
		}
		case "bulletList":
			return listItems(item, false);
		case "orderedList":
			return listItems(item, true);
		case "codeBlock":
			return `\`\`\`${str(attrs?.["language"]) ?? ""}\n${childrenOf(item).map(inline).join("")}\n\`\`\``;
		case "blockquote":
		case "panel":
			return quoted(blocks(childrenOf(item)));
		case "rule":
			return "---";
		case "table":
			return table(childrenOf(item));
		case "mediaSingle":
		case "mediaGroup":
			return "[attachment]";
		case "blockCard":
			return str(attrs?.["url"]) ?? "";
		default:
			return item.content === undefined
				? inline(item)
				: blocks(childrenOf(item));
	}
};

function blocks(items: readonly Node[]): string {
	return items
		.map(block)
		.filter((text) => text.trim() !== "")
		.join("\n\n");
}

// A description or comment body as markdown. Nodes this does not know show
// their text, and one it cannot read at all shows nothing.
export const adfToMarkdown = (adf: unknown): string => {
	if (typeof adf === "string") return adf.trim();
	const doc = node.safeParse(adf);
	return doc.success ? blocks(childrenOf(doc.data)).trim() : "";
};
