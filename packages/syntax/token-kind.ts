// What a piece of code is drawn as, from its TextMate scopes. Chat's code
// blocks and the editor both go by this, so code looks the same in both.

// The token each kind takes its colour from.
export const kindColors = {
	text: "text",
	keyword: "syntax-keyword",
	string: "syntax-string",
	number: "syntax-number",
	comment: "syntax-comment",
	type: "syntax-type",
	punctuation: "text-soft",
	link: "accent",
} as const;

export type TokenKind = keyof typeof kindColors;

// A selector covers the scopes under it, and the longest one wins.
export const kindScopes: Record<TokenKind, readonly string[]> = {
	// Code inside a string or a text is code again.
	text: ["meta.embedded", "meta.template.expression", "meta.interpolation"],
	keyword: [
		"keyword",
		"keyword.operator.expression",
		"keyword.operator.new",
		"storage",
		"variable.language",
		"entity.name.tag",
		"markup.heading",
		"punctuation.definition.template-expression",
		"punctuation.section.embedded",
	],
	string: [
		"string",
		"punctuation.definition.string",
		"markup.inline.raw",
		"markup.fenced_code",
	],
	number: [
		"constant.numeric",
		"constant.language",
		"constant.other.color",
		"support.constant",
	],
	comment: [
		"comment",
		"punctuation.definition.comment",
		"string.quoted.docstring",
	],
	type: [
		"entity.name.type",
		"entity.name.class",
		"entity.name.function",
		"entity.other.inherited-class",
		"entity.other.attribute-name",
		"support.class",
		"support.function",
		"support.type",
		"punctuation.support.type.property-name",
	],
	punctuation: ["punctuation", "keyword.operator", "meta.brace"],
	link: ["markup.underline.link"],
};

const isKind = (name: string): name is TokenKind =>
	Object.hasOwn(kindColors, name);

export const kinds: readonly TokenKind[] =
	Object.keys(kindColors).filter(isKind);

const bySelector = new Map(
	kinds.flatMap((kind) =>
		kindScopes[kind].map((selector) => [selector, kind] as const),
	),
);

const scopeKind = (scope: string): TokenKind | undefined => {
	for (let selector = scope; selector !== ""; ) {
		const kind = bySelector.get(selector);
		if (kind !== undefined) return kind;
		selector = selector.slice(0, Math.max(selector.lastIndexOf("."), 0));
	}
	return undefined;
};

// A token's kind, from its scopes, outermost first: the innermost scope that
// a selector covers decides, as in a TextMate theme.
export const tokenKind = (scopes: readonly string[]): TokenKind => {
	for (let index = scopes.length - 1; index >= 0; index -= 1) {
		const kind = scopeKind(scopes[index] ?? "");
		if (kind !== undefined) return kind;
	}
	return "text";
};
