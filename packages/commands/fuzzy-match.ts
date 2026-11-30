// The fuzzy filter behind the palette, the project tree and the file lists:
// which items match what was typed, best first, and where. File paths have
// their own ranking.
export { fuzzyFind, fuzzyMatch } from "./lib/fuzzy-match.ts";
export type { FuzzyMatch } from "./lib/fuzzy-score.ts";
export { matchPaths, type PathMatch } from "./lib/path-match.ts";
