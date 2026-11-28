import * as z from "zod";

// A text search across a worktree's files (docs/spec/07-editor-files-terminal.md).
// Offsets and columns count UTF-16 units, as JavaScript strings and the
// editor do.

export const textQuery = z.object({
	// Literal text, or a regular expression with `regex`. One line only.
	text: z
		.string()
		.min(1)
		.regex(/^[^\n\r]*$/, "A search is for one line of text"),
	// False: smart case, so only a capital makes the search case-sensitive.
	matchCase: z.boolean(),
	wholeWord: z.boolean(),
	regex: z.boolean(),
	// Search hidden files, and files git ignores.
	hidden: z.boolean(),
	ignored: z.boolean(),
});

const span = z.object({
	start: z.number().int().nonnegative(),
	end: z.number().int().nonnegative(),
});

// One matching line.
export const textMatch = z.object({
	// Relative to the worktree, with `/`.
	path: z.string(),
	// From 1.
	line: z.number().int().positive(),
	// Of the first match, from 1.
	column: z.number().int().positive(),
	// Of the first match.
	length: z.number().int().nonnegative(),
	// The line, or the part of it around the first match.
	excerpt: z.string(),
	// The matches in the excerpt.
	highlights: z.array(span),
	// The matches in the whole line.
	ranges: z.array(span),
});

export const textSearchResult = z.discriminatedUnion("kind", [
	// Sorted by path and line. `truncated` when there were more than were
	// returned.
	z.object({
		kind: z.literal("matches"),
		matches: z.array(textMatch),
		truncated: z.boolean(),
	}),
	// Not a regular expression ripgrep takes.
	z.object({ kind: z.literal("invalid"), message: z.string() }),
	// A newer search of the same worktree took its place.
	z.object({ kind: z.literal("superseded") }),
]);

export type TextQuery = z.infer<typeof textQuery>;
export type TextMatch = z.infer<typeof textMatch>;
export type TextSearchResult = z.infer<typeof textSearchResult>;
