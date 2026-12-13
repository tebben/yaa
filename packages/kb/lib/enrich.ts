import type { Block } from "@yaa/contracts/kb";
import * as z from "zod";

// What the rules find out about a document (docs/spec/16-knowledge-base.md,
// Ingest, Enrich). Null where they found nothing.
export type Enrichment = {
	title: string | null;
	summary: string | null;
	date: number | null;
	language: string | null;
	// From the space's vocabulary; added to the tags the document has.
	tags: string[];
	// New tags a summary model suggested, outside the vocabulary; the rules
	// suggest none.
	suggested: string[];
};

const MAX_TITLE = 80;
const MAX_SUMMARY = 200;
const MIN_SUMMARY = 40;
// How much text language and date detection look at.
const SAMPLE = 4000;
const DATE_SAMPLE = 1000;

// Short, common words that mark each language; enough to tell them apart
// in a few hundred words.
const STOPWORDS: Record<string, readonly string[]> = {
	en: [
		"the",
		"and",
		"of",
		"to",
		"is",
		"that",
		"for",
		"it",
		"with",
		"as",
		"on",
		"this",
		"are",
		"be",
		"by",
		"you",
		"not",
		"or",
		"from",
		"was",
	],
	nl: [
		"het",
		"een",
		"en",
		"van",
		"is",
		"dat",
		"op",
		"te",
		"voor",
		"met",
		"zijn",
		"niet",
		"aan",
		"er",
		"je",
		"ook",
		"als",
		"bij",
		"naar",
		"wordt",
	],
	fr: [
		"le",
		"la",
		"les",
		"des",
		"et",
		"du",
		"un",
		"une",
		"est",
		"que",
		"pour",
		"dans",
		"pas",
		"sur",
		"au",
		"avec",
		"ce",
		"qui",
		"sont",
		"il",
	],
	de: [
		"der",
		"die",
		"das",
		"und",
		"ist",
		"nicht",
		"mit",
		"den",
		"ein",
		"eine",
		"zu",
		"von",
		"auf",
		"für",
		"sich",
		"dem",
		"des",
		"auch",
		"es",
		"wird",
	],
};
const MIN_WORDS = 20;
// The share of words that must be the winner's stopwords.
const MIN_SHARE = 0.08;

// The language most of the text's common words belong to, as an ISO 639-1
// code: English, Dutch, French or German; null when the text is too short
// or none stands out.
export const detectLanguage = (text: string): string | null => {
	const words =
		text
			.slice(0, SAMPLE)
			.toLowerCase()
			.match(/\p{L}+/gu) ?? [];
	if (words.length < MIN_WORDS) return null;
	const scores = Object.entries(STOPWORDS).map(([language, list]) => {
		const set = new Set(list);
		return { language, hits: words.filter((word) => set.has(word)).length };
	});
	scores.sort((a, b) => b.hits - a.hits);
	const [best, next] = scores;
	if (best === undefined || best.hits / words.length < MIN_SHARE) return null;
	return next !== undefined && next.hits >= best.hits ? null : best.language;
};

const MONTHS: Record<string, number> = {};
for (const [index, names] of [
	["january", "januari", "janvier", "jan"],
	["february", "februari", "février", "fevrier", "feb", "fév"],
	["march", "maart", "mars", "mar", "mrt"],
	["april", "avril", "apr", "avr"],
	["may", "mei", "mai"],
	["june", "juni", "juin", "jun"],
	["july", "juli", "juillet", "jul"],
	["august", "augustus", "août", "aout", "aug"],
	["september", "septembre", "sep", "sept"],
	["october", "oktober", "octobre", "oct", "okt"],
	["november", "novembre", "nov"],
	["december", "décembre", "decembre", "dec", "déc"],
].entries()) {
	for (const name of names) MONTHS[name] = index;
}
const MONTH = Object.keys(MONTHS)
	.sort((a, b) => b.length - a.length)
	.join("|");

const utc = (year: number, month: number, day: number): number | null => {
	if (year < 1900 || year > 2100 || month < 0 || month > 11) return null;
	const time = Date.UTC(year, month, day);
	return new Date(time).getUTCDate() === day ? time : null;
};

const PATTERNS: readonly [RegExp, (m: RegExpExecArray) => number | null][] = [
	// 2026-03-15, 2026_03_15, 20260315
	[
		/(?<!\d)((?:19|20)\d\d)[-_.]?(0[1-9]|1[0-2])[-_.]?(0[1-9]|[12]\d|3[01])(?!\d)/,
		(m) => utc(Number(m[1]), Number(m[2]) - 1, Number(m[3])),
	],
	// 15-03-2026, 15/3/2026, 15.03.2026: day first, as in Europe
	[
		/(?<!\d)(\d{1,2})[-/.](\d{1,2})[-/.]((?:19|20)\d\d)(?!\d)/,
		(m) => utc(Number(m[3]), Number(m[2]) - 1, Number(m[1])),
	],
	// 15 March 2026, 15 maart 2026, 15 mars 2026, 1er mars 2026
	[
		new RegExp(
			`(?<!\\d)(\\d{1,2})(?:er|st|nd|rd|th)?\\.? (${MONTH})\\.? ((?:19|20)\\d\\d)(?!\\d)`,
			"iu",
		),
		(m) =>
			utc(Number(m[3]), MONTHS[(m[2] ?? "").toLowerCase()] ?? -1, Number(m[1])),
	],
	// March 15, 2026
	[
		new RegExp(
			`(?<![\\p{L}])(${MONTH})\\.? (\\d{1,2})(?:st|nd|rd|th)?,? ((?:19|20)\\d\\d)(?!\\d)`,
			"iu",
		),
		(m) =>
			utc(Number(m[3]), MONTHS[(m[1] ?? "").toLowerCase()] ?? -1, Number(m[2])),
	],
];

// The first date written in the text, in the forms English, Dutch and
// French write it; null when there is none.
export const findDate = (text: string): number | null => {
	let found: { at: number; time: number } | undefined;
	for (const [pattern, read] of PATTERNS) {
		const match = pattern.exec(text);
		if (match === null) continue;
		const time = read(match);
		if (time !== null && (found === undefined || match.index < found.at)) {
			found = { at: match.index, time };
		}
	}
	return found?.time ?? null;
};

const firstSentence = (text: string): string => {
	const sentence = /^.+?[.!?](?=\s|$)/su.exec(text)?.[0] ?? text;
	const flat = sentence.replace(/\s+/g, " ").trim();
	return flat.length <= MAX_SUMMARY
		? flat
		: `${flat.slice(0, MAX_SUMMARY - 1).trimEnd()}…`;
};

// Rules first: a title from the first heading or a short first line, a
// summary from the first paragraph's first sentence, the date from the
// file's name or the top of the text, the language, and the vocabulary's
// tags that the title, headings or summary name. The store keeps a title
// the user set and a date the document has.
export const enrich = ({
	fileName,
	blocks,
	vocabulary,
}: {
	fileName: string;
	blocks: readonly Block[];
	vocabulary: readonly string[];
}): Enrichment => {
	const text = blocks.map((block) => block.text).join("\n");
	const first = blocks[0];
	const firstLine = first?.text.split("\n")[0]?.trim() ?? "";
	const heading = blocks.find((block) => block.type === "heading")?.text;
	const title =
		heading ??
		(first?.type === "paragraph" && firstLine.length <= MAX_TITLE
			? firstLine.replace(/[.:]$/, "")
			: "");
	const paragraph = blocks.find(
		(block) => block.type === "paragraph" && block.text.length >= MIN_SUMMARY,
	);
	const summary =
		paragraph === undefined ? null : firstSentence(paragraph.text);
	return {
		title: title === "" ? null : title.slice(0, MAX_TITLE),
		summary,
		date: findDate(fileName) ?? findDate(text.slice(0, DATE_SAMPLE)),
		language: detectLanguage(text),
		tags: ruleTags({ title, summary, blocks }, vocabulary),
		suggested: [],
	};
};

// The vocabulary's tags that a document's title, headings or summary name.
export const ruleTags = (
	{
		title,
		summary,
		blocks,
	}: { title: string; summary: string | null; blocks: readonly Block[] },
	vocabulary: readonly string[],
): string[] =>
	tagsIn(
		[
			title,
			summary ?? "",
			...blocks
				.filter((block) => block.type === "heading")
				.map((block) => block.text),
		].join("\n"),
		vocabulary,
	);

// The vocabulary's tags written as words in the text, ignoring case and
// accents.
export const tagsIn = (
	text: string,
	vocabulary: readonly string[],
): string[] => {
	const fold = (value: string) =>
		value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
	const words = ` ${fold(text).replace(/[^\p{L}\p{N}]+/gu, " ")} `;
	return vocabulary.filter((tag) => {
		const phrase = fold(tag)
			.replace(/[^\p{L}\p{N}]+/gu, " ")
			.trim();
		return phrase !== "" && words.includes(` ${phrase} `);
	});
};

// How much of a document a summary model reads: its start says most of
// what it is, and keeps the answer quick on a CPU.
const MODEL_SAMPLE = 6000;

// What a summary model answers.
export const description = z.object({
	title: z.string(),
	summary: z.string(),
	language: z.string(),
	tags: z.array(z.string()),
	suggested: z.array(z.string()),
});
export type Description = z.infer<typeof description>;

// How many new tags a model may suggest, and how long each may be.
const MAX_SUGGESTED = 3;
const MAX_TAG = 30;

// The JSON Schema its server holds the answer to: tags only from the
// vocabulary, at most five.
export const descriptionSchema = (vocabulary: readonly string[]) => ({
	type: "object",
	properties: {
		title: { type: "string" },
		summary: { type: "string" },
		language: { type: "string" },
		tags: {
			type: "array",
			items:
				vocabulary.length === 0 ? { type: "string" } : { enum: vocabulary },
			maxItems: vocabulary.length === 0 ? 0 : 5,
		},
		suggested: {
			type: "array",
			items: { type: "string", maxLength: MAX_TAG },
			maxItems: MAX_SUGGESTED,
		},
	},
	required: ["title", "summary", "language", "tags", "suggested"],
	additionalProperties: false,
});

// What a summary model is asked about a document.
export const describePrompt = (
	blocks: readonly Block[],
	vocabulary: readonly string[],
): string =>
	[
		"Describe the document below for a search index. Answer in JSON with:",
		"- title: a short title, at most 8 words, in the document's language",
		"- summary: one sentence of at most 30 words on what it is and what it is for, in the document's language",
		'- language: the document\'s main language as an ISO 639-1 code, such as "en", "nl" or "fr"',
		vocabulary.length === 0
			? "- tags: an empty list"
			: `- tags: those of these that fit the document, if any: ${vocabulary.join(", ")}`,
		`- suggested: up to ${MAX_SUGGESTED} short new tags, not in that list, that would help find this document and others like it; an empty list when none would`,
		"",
		"<document>",
		blocks
			.map((block) => block.text)
			.join("\n\n")
			.slice(0, MODEL_SAMPLE),
		"</document>",
	].join("\n");

const clean = (text: string, max: number): string | null => {
	const flat = text.replace(/\s+/g, " ").trim();
	if (flat === "") return null;
	return flat.length <= max ? flat : `${flat.slice(0, max - 1).trimEnd()}…`;
};

// An agent's answer, which no schema holds: the JSON object in its reply,
// with or without a code fence around it.
export const parseDescription = (reply: string): Description => {
	const start = reply.indexOf("{");
	const end = reply.lastIndexOf("}");
	if (start === -1 || end < start) {
		throw new Error("The reply holds no JSON object");
	}
	return description.parse(JSON.parse(reply.slice(start, end + 1)));
};

const fold = (tag: string) => tag.trim().toLowerCase();

// A summary model's answer over the rules' findings: its title, summary and
// language where it gave them, the rules' where it did not, and the tags of
// both. The date stays the rules', which read it as written. The new tags
// it suggests are kept unless the vocabulary has them or the user
// dismissed them.
export const withDescription = (
	rules: Enrichment,
	answer: Description,
	{
		vocabulary,
		dismissed,
	}: { vocabulary: readonly string[]; dismissed: readonly string[] },
): Enrichment => {
	const known = new Set([...vocabulary, ...dismissed].map(fold));
	const suggested = new Map<string, string>();
	for (const tag of answer.suggested) {
		const name = clean(tag, MAX_TAG);
		if (name !== null && !known.has(fold(name)) && !suggested.has(fold(name))) {
			suggested.set(fold(name), name);
		}
	}
	const language = answer.language.trim().toLowerCase();
	return {
		title: clean(answer.title, MAX_TITLE) ?? rules.title,
		summary: clean(answer.summary, MAX_SUMMARY) ?? rules.summary,
		date: rules.date,
		language: /^[a-z]{2}$/.test(language) ? language : rules.language,
		tags: [
			...new Set([
				...rules.tags,
				...vocabulary.filter((tag) =>
					answer.tags.some((given) => fold(given) === fold(tag)),
				),
			]),
		],
		suggested: [...suggested.values()].slice(0, MAX_SUGGESTED),
	};
};
