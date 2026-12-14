import type { RecallFact, RecallPassage } from "@yaa/contracts/agent-events";
import { linkText } from "@yaa/contracts/links";

export type RecallItem = RecallPassage | RecallFact;

// A passage or fact the knowledge base recalled in the chat, by the number
// its chip shows: the order the chat first recalled it in.
export type Citation = { number: number; item: RecallItem };

export type CitedPart = { text: string } | { citation: Citation };

// The tokens agents cite the knowledge base by (docs/spec/05-agents-chat.md,
// Knowledge recall): `[kb:12]`, `[kb:12 p.3]`, `[kb:12 p.3-4]`, `[fact:4]`.
const TOKEN = /\[(?:kb:\d+(?: p\.\d+(?:-\d+)?)?|fact:\d+)\]/g;

// A text with each token the chat recalled as a citation; a token it never
// recalled stays text, so a chip always opens something.
export const citedParts = (
	text: string,
	citations: Readonly<Record<string, Citation>>,
): CitedPart[] => {
	const parts: CitedPart[] = [];
	let from = 0;
	for (const match of text.matchAll(TOKEN)) {
		const citation = citations[match[0]];
		if (citation === undefined) continue;
		if (match.index > from) parts.push({ text: text.slice(from, match.index) });
		parts.push({ citation });
		from = match.index + match[0].length;
	}
	if (from < text.length) parts.push({ text: text.slice(from) });
	return parts;
};

// The yaa link that shows a recalled item in the Knowledge section: a
// passage's document at its page, opened with its original when asked, or
// the fact among its space's facts.
export const recallLink = (item: RecallItem, original: boolean): string =>
	linkText({
		kind: "section",
		section: "knowledge",
		path:
			item.kind === "fact"
				? `space/${encodeURIComponent(item.space)}/facts/${item.fact}`
				: original
					? `document/${item.document}/original`
					: item.pageFrom === null
						? `document/${item.document}`
						: `document/${item.document}/page/${item.pageFrom}`,
	});

// What Copy puts on the clipboard: the item's text with its token, so a
// pasted quote still says where it came from.
export const recallText = (item: RecallItem): string =>
	item.kind === "fact"
		? `${item.title}: ${item.body} ${item.token}`
		: `${item.text} ${item.token}`;

// The yaa link that searches every space for what the agent searched.
export const recallSearchLink = (query: string): string =>
	linkText({
		kind: "section",
		section: "knowledge",
		path: `search/${encodeURIComponent(query)}`,
	});

// Where a recalled item is from, after its title: a fact's space, or a
// passage's space, page and section, without the document's own title as
// its first heading.
export const recallWhere = (item: RecallItem): string => {
	if (item.kind === "fact") return `fact · ${item.spaceName}`;
	const headings =
		item.headingPath[0] === item.title
			? item.headingPath.slice(1)
			: item.headingPath;
	const page =
		item.pageFrom === null
			? []
			: [
					item.pageTo === null || item.pageTo === item.pageFrom
						? `page ${item.pageFrom}`
						: `pages ${item.pageFrom}–${item.pageTo}`,
				];
	return [
		item.spaceName,
		...page,
		...(headings.length === 0 ? [] : [headings.join(" › ")]),
	].join(" · ");
};

const counted = (n: number, one: string, many: string) =>
	`${n} ${n === 1 ? one : many}`;

// A recall card's head: how many facts and passages, from which spaces.
export const recallSummary = (items: readonly RecallItem[]): string => {
	const facts = items.filter((item) => item.kind === "fact").length;
	const passages = items.length - facts;
	const spaces = [...new Set(items.map((item) => item.spaceName))];
	return [
		[
			...(facts === 0 ? [] : [counted(facts, "fact", "facts")]),
			...(passages === 0 ? [] : [counted(passages, "passage", "passages")]),
		].join(" · "),
		`from ${spaces.join(", ")}`,
	].join(" ");
};

// A recalled item's text as the card shows it: a fact's Markdown without
// its marks, which two clamped lines cannot render.
export const recallBody = (item: RecallItem): string =>
	item.kind === "fact"
		? item.body.replace(/(\*\*|__|`)/g, "").replace(/^#+\s+/gm, "")
		: item.text;
