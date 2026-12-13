import type { TextQuery } from "@yaa/contracts/text-search";

// ripgrep's arguments for a query, searching the working folder. The query
// is only ever the value of `-e`, so one that starts with `-` stays text.
// The user's ripgrep configuration must not change what is found.
export const ripgrepArguments = ({
	text,
	matchCase,
	wholeWord,
	regex,
	hidden,
	ignored,
}: TextQuery): string[] => [
	"--json",
	"--no-config",
	// Paths in a worktree are written with `/`, on Windows too.
	"--path-separator=/",
	matchCase ? "--case-sensitive" : "--smart-case",
	...(wholeWord ? ["--word-regexp"] : []),
	...(regex ? [] : ["--fixed-strings"]),
	...(hidden ? ["--hidden"] : []),
	...(ignored ? ["--no-ignore"] : []),
	"--glob=!.git",
	// The editor opens no larger file.
	"--max-filesize=10M",
	"-e",
	text,
	".",
];
