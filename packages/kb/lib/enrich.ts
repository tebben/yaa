import type { Block } from "@yaa/contracts/kb";

// What the rules find out about a document (docs/spec/16-knowledge-base.md,
// Ingest, Enrich). Null where they found nothing.
export type Enrichment = {
	title: string | null;
	summary: string | null;
	date: number | null;
	language: string | null;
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
// file's name or the top of the text, and the language. The store keeps a
// title or date the user or the file gave.
export const enrich = ({
	fileName,
	blocks,
}: {
	fileName: string;
	blocks: readonly Block[];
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
	return {
		title: title === "" ? null : title.slice(0, MAX_TITLE),
		summary: paragraph === undefined ? null : firstSentence(paragraph.text),
		date: findDate(fileName) ?? findDate(text.slice(0, DATE_SAMPLE)),
		language: detectLanguage(text),
	};
};
