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
// passage's document, opened with its original when asked, or the facts.
export const recallLink = (item: RecallItem, original: boolean): string =>
	linkText({
		kind: "section",
		section: "knowledge",
		path:
			item.kind === "fact"
				? "facts"
				: `document/${item.document}${original ? "/original" : ""}`,
	});

// What Copy puts on the clipboard: the item's text with its token, so a
// pasted quote still says where it came from.
export const recallText = (item: RecallItem): string =>
	item.kind === "fact"
		? `${item.title}: ${item.body} ${item.token}`
		: `${item.text} ${item.token}`;
