// What settling a conflict writes in place of it.
import { type ConflictBlock, conflictLines } from "@yaa/contracts/conflicts";

export type Take = "current" | "incoming" | "both" | "bothIncomingFirst";

// The lines that replace the block, markers and all.
export const takeLines = (
	lines: readonly string[],
	block: ConflictBlock,
	take: Take,
): string[] => {
	const current = conflictLines(lines, block, "current");
	const incoming = conflictLines(lines, block, "incoming");
	switch (take) {
		case "current":
			return current;
		case "incoming":
			return incoming;
		case "both":
			return [...current, ...incoming];
		case "bothIncomingFirst":
			return [...incoming, ...current];
	}
};

// The conflict to act on at a line: the one holding it, or else the next one,
// or the last.
export const blockAt = (
	blocks: readonly ConflictBlock[],
	line: number,
): number => {
	const found = blocks.findIndex((block) => block.end >= line);
	return found < 0 ? blocks.length - 1 : found;
};
