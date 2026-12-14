import type { TurnScript } from "../lib/turn-script.ts";

const COMMAND = "/recall";
const TOKEN = /\[(?:kb:\d+(?: p\.\d+(?:-\d+)?)?|fact:\d+)\]/g;

// What to search: the words after the command, or a default.
const queryOf = (prompt: string) =>
	prompt.slice(COMMAND.length).trim() || "deploy";

// An answer that cites the first few things the search found by their
// tokens, as a real agent is told to.
const cite = (answers: readonly string[]) => {
	const tokens = [...new Set(answers.join("\n").match(TOKEN) ?? [])].slice(
		0,
		3,
	);
	if (tokens.length === 0) return "The knowledge base has nothing on that.";
	const phrases = [
		"I'll follow the rule the knowledge base gives",
		", work the way the docs describe",
		", and keep to what they add",
	];
	return `${tokens.map((token, index) => `${phrases[index]} ${token}`).join("")}.`;
};

// Searches the knowledge base and answers with citations, so the chat shows
// a recall card and numbered chips (docs/spec/05-agents-chat.md, Knowledge
// recall).
export const recallTurn: TurnScript = {
	name: "recall",
	description: "Search the knowledge base and answer citing what it found",
	// The command, with what to search after it on the same line.
	matches: (prompt) => prompt.startsWith(`${COMMAND} `),
	steps: [
		{
			after: 200,
			tools: ({ prompt }) => [
				{ name: "kb_search", args: { query: queryOf(prompt) } },
			],
		},
		{ after: 300, reply: cite },
	],
	stop: { reason: "end_turn" },
};
