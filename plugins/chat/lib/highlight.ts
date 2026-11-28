import { loadHighlighter, THEME } from "@yaa/syntax/highlighter";
import type { ThemedToken } from "shiki/core";

export type CodeLines = ThemedToken[][];

// Blocks kept highlighted, so one scrolled back into view does not flash.
const CACHED = 200;
// Longer blocks stay plain: highlighting runs on the UI thread.
const LONGEST = 50_000;

const cache = new Map<string, Promise<CodeLines | undefined>>();

const tokenize = async (code: string, language: string) => {
	const shiki = await loadHighlighter();
	if (!shiki.getLoadedLanguages().includes(language)) return undefined;
	return shiki.codeToTokensBase(code, { lang: language, theme: THEME });
};

// The code's lines as coloured tokens; undefined for a language without a
// grammar here, or a block too long.
export const highlight = (
	code: string,
	language: string,
): Promise<CodeLines | undefined> => {
	if (code.length > LONGEST) return Promise.resolve(undefined);
	const key = `${language}\n${code}`;
	let lines = cache.get(key);
	if (lines === undefined) {
		lines = tokenize(code, language);
		cache.set(key, lines);
		const [oldest] = cache.keys();
		if (cache.size > CACHED && oldest !== undefined) cache.delete(oldest);
	}
	return lines;
};
