import { loadHighlighter, THEME } from "@yaa/syntax/highlighter";
import { expect, test } from "vitest";

test("a token's colour is its kind's CSS variable", async () => {
	const highlighter = await loadHighlighter();
	const [line] = highlighter.codeToTokensBase("const a = 1;", {
		lang: "typescript",
		theme: THEME,
		// Shiki stops a line after 500 ms, which compiling the grammar's
		// patterns can take on a busy machine.
		tokenizeTimeLimit: 0,
	});
	expect(line?.map((token) => [token.content.trim(), token.color])).toEqual(
		expect.arrayContaining([
			["const", "var(--color-syntax-keyword)"],
			["1", "var(--color-syntax-number)"],
		]),
	);
});
