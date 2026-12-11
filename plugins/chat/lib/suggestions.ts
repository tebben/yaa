import { fuzzyMatch, matchPaths } from "@yaa/commands/fuzzy-match";
import { ATTACHMENT_MARK } from "@yaa/contracts/prompt-parts";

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

// What is typed of a file mention: an `@` that starts a word, or follows an
// attachment, at the end of the text before the cursor, and what follows it.
const MENTION = new RegExp(
	`(?:^|[\\s${ATTACHMENT_MARK}])@([^\\s${ATTACHMENT_MARK}]*)$`,
);
export const mentionQuery = (before: string): string | undefined =>
	MENTION.exec(before)?.[1];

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

// One line of the list that opens over the prompt: a command, a file or the
// worktree's issue.
export type Suggestion = { name: string; label: string; description: string };

// What to suggest for the prompt: for a mention, the worktree's issue and its
// files, otherwise the slash commands its text starts.
export const promptSuggestions = ({
	text,
	mention,
	files,
	issue,
	commands,
}: {
	text: string;
	// What is typed after `@` before the cursor, if anything is.
	mention: string | undefined;
	files: readonly string[];
	issue: { key: string; title: string } | undefined;
	commands: readonly { name: string; description: string }[];
}): Suggestion[] => {
	if (mention === undefined) {
		return suggestCommands(text, commands).map(({ name, description }) => ({
			name,
			label: `/${name}`,
			description,
		}));
	}
	return [
		...(issue !== undefined && mentionsIssue(mention)
			? [
					{
						name: ISSUE_MENTION,
						label: "@issue",
						description: `${issue.key} ${issue.title}`,
					},
				]
			: []),
		...suggestFiles(mention, files).map((path) => {
			const at = path.lastIndexOf("/");
			return {
				name: path,
				label: path.slice(at + 1),
				description: at < 0 ? "" : path.slice(0, at),
			};
		}),
	];
};
