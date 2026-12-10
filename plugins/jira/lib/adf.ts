import { markedTokens, parseMarkdown } from "@yaa/ui/markdown";
import type { MarkedToken, Token, Tokens } from "marked";
import * as z from "zod";

// Jira Cloud writes descriptions and comments as Atlassian Document Format, a
// tree of nodes. The panels read markdown, so it is converted here when read.
// A new issue's markdown body is converted the other way when it is created
// (docs/spec/04-connectors.md); comments go out as plain text.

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

// A checklist: each item's text after its box, and a nested checklist
// indented under it.
const taskItems = (list: Node): string =>
	childrenOf(list)
		.map((item) =>
			item.type === "taskList"
				? taskItems(item)
						.split("\n")
						.map((line) => `  ${line}`)
						.join("\n")
				: `- [${item.attrs?.["state"] === "DONE" ? "x" : " "}] ${childrenOf(item).map(inline).join("")}`,
		)
		.join("\n");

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
		case "taskList":
			return taskItems(item);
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

type AdfMark = { type: string; attrs?: Record<string, unknown> };
export type AdfNode = {
	type: string;
	// The document's format version, on the root only.
	version?: number;
	text?: string;
	attrs?: Record<string, unknown>;
	marks?: AdfMark[];
	content?: AdfNode[];
};

// Text with its marks; a line break inside it is a hard break, as GitHub
// shows one in an issue. ADF refuses an empty text node.
const textNodes = (text: string, marks: readonly AdfMark[]): AdfNode[] =>
	text.split("\n").flatMap((line, index) => [
		...(index > 0 ? [{ type: "hardBreak" }] : []),
		...(line === ""
			? []
			: [
					{
						type: "text",
						text: line,
						...(marks.length > 0 ? { marks: [...marks] } : {}),
					},
				]),
	]);

const inlineNodes = (
	tokens: readonly Token[],
	marks: readonly AdfMark[] = [],
): AdfNode[] =>
	markedTokens(tokens).flatMap((token): AdfNode[] => {
		switch (token.type) {
			case "text":
				return token.tokens === undefined
					? textNodes(token.text, marks)
					: inlineNodes(token.tokens, marks);
			case "strong":
				return inlineNodes(token.tokens, [...marks, { type: "strong" }]);
			case "em":
				return inlineNodes(token.tokens, [...marks, { type: "em" }]);
			case "del":
				return inlineNodes(token.tokens, [...marks, { type: "strike" }]);
			// Code takes no other mark but a link.
			case "codespan":
				return textNodes(token.text, [
					...marks.filter(({ type }) => type === "link"),
					{ type: "code" },
				]);
			case "link":
				return inlineNodes(token.tokens, [
					...marks,
					{ type: "link", attrs: { href: token.href } },
				]);
			case "image":
				return textNodes(token.text || token.href, [
					...marks,
					{ type: "link", attrs: { href: token.href } },
				]);
			case "br":
				return [{ type: "hardBreak" }];
			case "escape":
			case "html":
				return textNodes(token.text, marks);
			default:
				return [];
		}
	});

const paragraph = (tokens: readonly Token[]): AdfNode => ({
	type: "paragraph",
	content: inlineNodes(tokens),
});

// The inline tokens of a block that holds text: a paragraph, or the bare
// text of a tight list's item.
const inlineOf = (token: MarkedToken): readonly Token[] | undefined =>
	token.type === "paragraph"
		? token.tokens
		: token.type === "text"
			? (token.tokens ?? [token])
			: undefined;

// Converts one markdown text; the task ids only need to differ within it.
const createConverter = () => {
	let taskId = 0;

	const taskItem = (item: Tokens.ListItem): AdfNode[] => {
		const [first, ...rest] = markedTokens(item.tokens).filter(
			({ type }) => type !== "checkbox" && type !== "space",
		);
		const lead = first === undefined ? [] : (inlineOf(first) ?? []);
		// A task item holds text only: a nested task list follows it, and
		// any other block joins its text on a line of its own.
		const nested = rest.flatMap((token) =>
			token.type === "list" && isTaskList(token) ? [token] : [],
		);
		const other = rest.filter(
			(token) => !(token.type === "list" && isTaskList(token)),
		);
		taskId += 1;
		return [
			{
				type: "taskItem",
				attrs: {
					localId: `task-${taskId}`,
					state: item.checked === true ? "DONE" : "TODO",
				},
				content: [
					...inlineNodes(lead),
					...other.flatMap((token) => [
						{ type: "hardBreak" },
						...textNodes(token.raw.trim(), []),
					]),
				],
			},
			...nested.map(list),
		];
	};

	const listItem = (item: Tokens.ListItem): AdfNode => {
		const content = blockNodes(item.tokens);
		const checkbox =
			item.task && content[0]?.type === "paragraph"
				? [{ type: "text", text: item.checked === true ? "[x] " : "[ ] " }]
				: [];
		const [head, ...tail] = content;
		return {
			type: "listItem",
			content:
				head === undefined
					? [{ type: "paragraph", content: [] }]
					: head.type === "paragraph"
						? [
								{ ...head, content: [...checkbox, ...(head.content ?? [])] },
								...tail,
							]
						: [{ type: "paragraph", content: [] }, ...content],
		};
	};

	const list = (token: Tokens.List): AdfNode => {
		if (isTaskList(token)) {
			taskId += 1;
			return {
				type: "taskList",
				attrs: { localId: `task-${taskId}` },
				content: token.items.flatMap(taskItem),
			};
		}
		return {
			type: token.ordered ? "orderedList" : "bulletList",
			...(token.ordered && typeof token.start === "number" && token.start !== 1
				? { attrs: { order: token.start } }
				: {}),
			content: token.items.map(listItem),
		};
	};

	const tableCell = (type: string, cell: Tokens.TableCell): AdfNode => ({
		type,
		content: [paragraph(cell.tokens)],
	});

	const blockNodes = (tokens: readonly Token[]): AdfNode[] =>
		markedTokens(tokens).flatMap((token): AdfNode[] => {
			switch (token.type) {
				case "paragraph":
				case "text":
					return [paragraph(inlineOf(token) ?? [])];
				case "heading":
					return [
						{
							type: "heading",
							attrs: { level: Math.min(Math.max(token.depth, 1), 6) },
							content: inlineNodes(token.tokens),
						},
					];
				case "code":
					return [
						{
							type: "codeBlock",
							...(token.lang ? { attrs: { language: token.lang } } : {}),
							content:
								token.text === "" ? [] : [{ type: "text", text: token.text }],
						},
					];
				case "blockquote":
					return [{ type: "blockquote", content: blockNodes(token.tokens) }];
				case "list":
					return [list(token)];
				case "hr":
					return [{ type: "rule" }];
				case "table":
					return [
						{
							type: "table",
							content: [
								{
									type: "tableRow",
									content: token.header.map((cell) =>
										tableCell("tableHeader", cell),
									),
								},
								...token.rows.map((row) => ({
									type: "tableRow",
									content: row.map((cell) => tableCell("tableCell", cell)),
								})),
							],
						},
					];
				case "html":
					return token.text.trim() === ""
						? []
						: [
								{
									type: "paragraph",
									content: textNodes(token.text.trim(), []),
								},
							];
				default:
					return [];
			}
		});

	return blockNodes;
};

const isTaskList = (token: Tokens.List): boolean =>
	token.items.length > 0 && token.items.every(({ task }) => task);

// A markdown body as an ADF document: headings, paragraphs, emphasis, lists,
// task lists, code, quotes, tables and links (docs/spec/04-connectors.md).
export const markdownToAdf = (markdown: string): AdfNode => {
	const content = createConverter()(parseMarkdown(markdown));
	return {
		type: "doc",
		version: 1,
		content:
			content.length === 0 ? [{ type: "paragraph", content: [] }] : content,
	};
};
