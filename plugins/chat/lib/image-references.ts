import { imageMime } from "@yaa/contracts/worktree-files";
import type { MarkedToken, Token } from "marked";
import { linkedFile, mentionedFile } from "./file-reference.ts";
import { markedTokens } from "./markdown-tokens.ts";

// The worktree's image a markdown link or image points to, if it does.
export const linkedImage = (href: string, root: string): string | undefined => {
	const path = linkedFile(href, root)?.path;
	return path !== undefined && imageMime(path) !== undefined ? path : undefined;
};

// A token and every token inside it, in reading order.
const walk = (token: MarkedToken): MarkedToken[] => {
	const inside: readonly Token[] =
		token.type === "list"
			? token.items
			: token.type === "table"
				? [token.header, ...token.rows].flat().flatMap((cell) => cell.tokens)
				: "tokens" in token
					? (token.tokens ?? [])
					: [];
	return [token, ...markedTokens(inside).flatMap(walk)];
};

// For each block of a message, the images to show under it: those it names by
// a link or a path that no earlier block did and the message embeds nowhere,
// where they show already.
export const namedImages = (
	blocks: readonly MarkedToken[],
	root: string,
): string[][] => {
	const tokens = blocks.map(walk);
	const taken = new Set(
		tokens
			.flat()
			.flatMap((token) =>
				token.type === "image" ? [linkedImage(token.href, root)] : [],
			),
	);
	return tokens.map((block) =>
		block.flatMap((token) => {
			const path =
				token.type === "link"
					? linkedImage(token.href, root)
					: token.type === "codespan"
						? mentionedFile(token.text, root)?.path
						: undefined;
			if (path === undefined || imageMime(path) === undefined) return [];
			if (taken.has(path)) return [];
			taken.add(path);
			return [path];
		}),
	);
};
