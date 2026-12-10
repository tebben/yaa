import type { TurnScript, TurnStep } from "../lib/turn-script.ts";

const say = (after: number, value: string): TurnStep => ({
	after,
	update: {
		sessionUpdate: "agent_message_chunk",
		content: { type: "text", text: value },
	},
});

const snapBody = [
	"## Problem",
	"",
	"Snapping only finds vertices, so measuring along a road means clicking vertex by vertex.",
	"",
	"## Done when",
	"",
	"- [ ] A measurement can start and end mid-edge",
	"- [ ] Vertices win when both are in range",
].join("\n");

const cueBody = [
	"## Problem",
	"",
	"Nothing shows what the measure tool snapped to.",
	"",
	"## Done when",
	"",
	"- [ ] The snapped vertex or edge is outlined while measuring",
].join("\n");

// Searches the project's tracker, then drafts two issues with yaa's tools
// (docs/spec/05-agents-chat.md, Issue drafts), and ends its turn.
export const issuesTurn: TurnScript = {
	name: "issues",
	description: "Draft two issues with the issue tools",
	steps: [
		say(200, "Looking for issues like these first. "),
		{
			after: 200,
			tools: () => [{ name: "issue_search", args: { query: "snap" } }],
		},
		say(200, "None covers it, so I split it in two."),
		{
			after: 200,
			tools: () => [
				{
					name: "issue_draft",
					args: {
						title: "Measure tool: snap to edges as well as vertices",
						body: snapBody,
						labels: ["enhancement"],
					},
				},
				{
					name: "issue_draft",
					args: {
						title: "Show the snap target in the measure overlay",
						body: cueBody,
						labels: ["enhancement"],
					},
				},
			],
		},
	],
	stop: { reason: "end_turn" },
};

// New issue's Draft with AI, as core asks for it: the title, the body, and a
// labels line (docs/spec/04-connectors.md).
export const issueFormDraftTurn: TurnScript = {
	name: "issue-form-draft",
	description: "Draft an issue for New issue's Draft with AI",
	matches: (prompt) =>
		prompt.includes("Reply with the issue's title on the first line"),
	steps: [
		say(
			600,
			[
				"Measure tool: snap to edges as well as vertices",
				"",
				snapBody,
				"",
				"Labels: enhancement",
			].join("\n"),
		),
	],
	stop: { reason: "end_turn" },
};

// What the user decided of a draft, as core sends it.
export const issueDecidedTurn: TurnScript = {
	name: "issue-decided",
	description: "Take note of a decided issue draft",
	matches: (prompt) => /^Issue draft \d+ (created|discarded)/.test(prompt),
	steps: [say(200, "Noted.")],
	stop: { reason: "end_turn" },
};

// Replaces the chat's first draft, as when the user asked for changes.
export const issueChangeTurn: TurnScript = {
	name: "issue-change",
	description: "Replace the first issue draft",
	steps: [
		{
			after: 200,
			tools: () => [
				{
					name: "issue_draft",
					args: {
						title: "Measure tool: snap to edges",
						body: snapBody,
						labels: ["enhancement"],
						replaces: "1",
					},
				},
			],
		},
	],
	stop: { reason: "end_turn" },
};
