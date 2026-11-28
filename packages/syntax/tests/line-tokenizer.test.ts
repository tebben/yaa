import { type LineTokenizer, lineTokenizer } from "@yaa/syntax/line-tokenizer";
import { expect, test } from "vitest";

// Each token's text with its kind, over several lines.
const kindsOf = (tokenizer: LineTokenizer, lines: string[]) => {
	let state = tokenizer.start;
	return lines.flatMap((line) => {
		const { tokens, end } = tokenizer.tokenize(line, state);
		state = end;
		return tokens.map((token, index) => [
			line.slice(token.startIndex, tokens[index + 1]?.startIndex).trim(),
			token.kind,
		]);
	});
};

test("Svelte's markup and script are both highlighted", async () => {
	const kinds = kindsOf(await lineTokenizer("svelte"), [
		'<script lang="ts">',
		"const count = 1;",
		"</script>",
		'<div class="box">{count}</div>',
	]);
	expect(kinds).toContainEqual(["const", "keyword"]);
	expect(kinds).toContainEqual(["1", "number"]);
	expect(kinds).toContainEqual(["div", "keyword"]);
	expect(kinds).toContainEqual(["class", "type"]);
	expect(kinds).toContainEqual(["box", "string"]);
});

test("JSX tags and attributes are highlighted", async () => {
	const kinds = kindsOf(await lineTokenizer("tsx"), [
		'const view = <div id="a">text</div>;',
	]);
	expect(kinds).toContainEqual(["div", "keyword"]);
	expect(kinds).toContainEqual(["id", "type"]);
	expect(kinds).toContainEqual(["text", "text"]);
});

test("a very long line stays plain", async () => {
	const tokenizer = await lineTokenizer("typescript");
	const { tokens } = tokenizer.tokenize("1;".repeat(10_000), tokenizer.start);
	expect(tokens).toEqual([{ startIndex: 0, kind: "text" }]);
});
