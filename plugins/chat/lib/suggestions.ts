import { fuzzyMatch, matchPaths } from "@yaa/commands/fuzzy-match";

type SlashCommand = { name: string };

// What is typed of a slash command: a draft that is a `/` and a word.
export const commandQuery = (draft: string): string | undefined =>
	/^\/(\S*)$/.exec(draft)?.[1];

// The commands to suggest for the draft, best first. None once the draft
// names the only match in full, so Enter sends it.
export const suggestCommands = <C extends SlashCommand>(
	draft: string,
	commands: readonly C[],
): C[] => {
	const query = commandQuery(draft);
	if (query === undefined) return [];
	const matches = fuzzyMatch(query, commands, ({ name }) => name);
	return matches.length === 1 && matches[0]?.name === query ? [] : matches;
};

// What is typed of a file mention: an `@` that starts a word at the end of
// the draft, and what follows it.
export const mentionQuery = (draft: string): string | undefined =>
	/(?:^|\s)@(\S*)$/.exec(draft)?.[1];

// The draft without the mention being typed at its end.
export const withoutMention = (draft: string): string =>
	draft.replace(/(^|\s)@\S*$/, "$1");

// The most files a mention lists.
const MENTION_LIMIT = 50;

// The files to suggest for what is typed after `@`, best first.
export const suggestFiles = (
	query: string,
	files: readonly string[],
): string[] =>
	matchPaths(query, files, (path) => path)
		.slice(0, MENTION_LIMIT)
		.map(({ item }) => item);

// The name of the suggestion for the worktree's issue. It starts with `/`, so
// no file path of the worktree is it.
export const ISSUE_MENTION = "/issue";

// Whether what is typed after `@` leads to `@issue`.
export const mentionsIssue = (query: string): boolean =>
	"issue".startsWith(query.toLowerCase());
