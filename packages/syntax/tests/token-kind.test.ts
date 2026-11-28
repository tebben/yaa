import { tokenKind } from "@yaa/syntax/token-kind";
import { expect, test } from "vitest";

test("the innermost covered scope decides", () => {
	expect(tokenKind(["source.ts", "comment.line", "meta.unknown"])).toBe(
		"comment",
	);
	expect(
		tokenKind(["string.template", "meta.embedded.line", "meta.unknown"]),
	).toBe("text");
});

test("the longest selector wins", () => {
	expect(tokenKind(["keyword.operator.assignment.ts"])).toBe("punctuation");
	expect(tokenKind(["keyword.operator.new.ts"])).toBe("keyword");
	expect(
		tokenKind(["string.quoted", "punctuation.definition.string.begin"]),
	).toBe("string");
});

test("a selector covers whole parts of a scope only", () => {
	expect(tokenKind(["keywords.other"])).toBe("text");
});
