// Git's conflicts as core and the views read them: the markers in a file, the
// names of the sides, and what an agent is asked to do about them.
import type { RepoState } from "./git.ts";
import type { GitChange, GitConflict } from "./worktree-files.ts";

// Whether the text still holds a line git puts around a conflict. `=======`
// alone is a heading underline in some files, so it does not count.
export const hasConflictMarkers = (text: string): boolean =>
	/^(<{7}|>{7}|\|{7})( |\r?$)/m.test(text);

// One conflict in a file's lines, by the numbers, from 1, of its marker
// lines. `base` is there when git wrote what both sides started from.
export type ConflictBlock = {
	start: number;
	base: number | undefined;
	middle: number;
	end: number;
};

const marker = (line: string, sign: string) =>
	line.startsWith(sign.repeat(7)) && [undefined, " ", "\r"].includes(line[7]);

export const parseConflicts = (lines: readonly string[]): ConflictBlock[] => {
	const blocks: ConflictBlock[] = [];
	let open: Partial<ConflictBlock> = {};
	for (const [index, line] of lines.entries()) {
		const number = index + 1;
		if (marker(line, "<")) open = { start: number };
		else if (open.start === undefined) continue;
		else if (marker(line, "|")) open.base = number;
		else if (marker(line, "=")) open.middle = number;
		else if (marker(line, ">") && open.middle !== undefined) {
			const { start, base, middle } = open;
			blocks.push({ start, base, middle, end: number });
			open = {};
		}
	}
	return blocks;
};

export type ConflictSide = "current" | "incoming";

// A side's lines in a conflict.
export const conflictLines = (
	lines: readonly string[],
	{ start, base, middle, end }: ConflictBlock,
	side: ConflictSide,
): string[] =>
	side === "current"
		? lines.slice(start, (base ?? middle) - 1)
		: lines.slice(middle, end - 1);

// What a file with the conflicts `blocks` shows on one side: the numbers of
// the first and last line each conflict's lines have in that side's text,
// found in order. A side without lines there has nothing to show.
export const sideRanges = (
	lines: readonly string[],
	blocks: readonly ConflictBlock[],
	side: ConflictSide,
	text: readonly string[],
): { start: number; end: number }[] => {
	let from = 0;
	return blocks.flatMap((block) => {
		const wanted = conflictLines(lines, block, side);
		if (wanted.length === 0) return [];
		for (let at = from; at + wanted.length <= text.length; at += 1) {
			if (wanted.every((line, offset) => text[at + offset] === line)) {
				from = at + wanted.length;
				return [{ start: at + 1, end: from }];
			}
		}
		return [];
	});
};

// What happened to the file, naming the sides by their branches: git's "ours"
// and "theirs" swap during a rebase.
export const conflictText = (
	conflict: GitConflict | undefined,
	{ current, incoming }: RepoState["sides"],
): string => {
	switch (conflict) {
		case "bothAdded":
			return "added by both";
		case "bothDeleted":
			return "deleted by both";
		case "addedByCurrent":
			return `added in ${current}`;
		case "addedByIncoming":
			return `added in ${incoming}`;
		case "deletedByCurrent":
			return `deleted in ${current}`;
		case "deletedByIncoming":
			return `deleted in ${incoming}`;
		default:
			return "both changed";
	}
};

const DOING = {
	rebase: "Rebasing",
	merge: "Merging",
	cherryPick: "Cherry-picking",
	revert: "Reverting",
} as const;

// The heading over what git stopped in the middle of.
export const operationTitle = ({ operation, sides }: RepoState): string => {
	if (operation === null) return "Conflicts from applying a stash";
	const { kind } = operation;
	if (kind === "rebase") return `${DOING[kind]} onto ${sides.current}`;
	if (kind === "merge") {
		return `${DOING[kind]} ${sides.incoming} into ${sides.current}`;
	}
	return `${DOING[kind]} ${sides.incoming}`;
};

export const conflictedChanges = (changes: readonly GitChange[]) =>
	changes.filter((change) => change.unstaged === "unmerged");

// The message that asks an agent to resolve the conflicted ones of `changes`.
export const resolveRequest = (
	state: RepoState,
	changes: readonly GitChange[],
): string => {
	const { operation, sides } = state;
	const commit =
		operation?.commit == null
			? ""
			: ` The commit being applied is ${operation.commit}, "${operation.subject}".`;
	const files = conflictedChanges(changes).map(
		({ path, conflict }) => `- ${path}: ${conflictText(conflict, sides)}`,
	);
	return [
		`Resolve the git conflicts in this worktree. ${operationTitle(state)}.${commit}`,
		`In conflict markers, "${sides.current}" is what the checkout holds and "${sides.incoming}" is what is being applied to it.`,
		"",
		...files,
		"",
		"Keep the intent of both sides, remove every conflict marker, and regenerate lockfiles and other generated files instead of merging them by hand. Do not stage files, commit, continue or abort: I will review your changes first.",
	].join("\n");
};
