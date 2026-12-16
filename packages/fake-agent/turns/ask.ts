import type { TurnScript } from "../lib/turn-script.ts";

// Three questions in one request, as Claude Code's adapter sends several:
// each choice has its question in the description, its options their own
// descriptions and a free-text field after it. The second choice has none,
// as Copilot CLI sends them. The reply says what the agent got.
export const askTurn: TurnScript = {
	name: "ask",
	description: "Ask three questions at once",
	steps: [
		{
			after: 200,
			question: {
				message: "Please answer the following questions.",
				schema: {
					type: "object",
					properties: {
						question_0: {
							type: "string",
							title: "Queue",
							description:
								"What should happen to a message sent during a turn?",
							oneOf: [
								{
									const: "queue",
									title: "Queue it",
									description: "It is sent when the turn ends.",
								},
								{
									const: "steer",
									title: "Steer the turn",
									description: "The agent reads it at its next step.",
								},
								{ const: "refuse", title: "Refuse it" },
							],
						},
						question_0_custom: {
							type: "string",
							title: "Other",
							description: "Type your own answer (optional).",
						},
						question_1: {
							type: "array",
							title: "Places",
							description: "Where should the queue show?",
							items: {
								anyOf: [
									{ const: "composer", title: "Above the composer" },
									{ const: "transcript", title: "In the transcript" },
									{ const: "header", title: "In the header" },
								],
							},
						},
						question_2: {
							type: "string",
							title: "Tests",
							description: "Anything the tests must cover?",
						},
					},
				},
			},
		},
		{
			after: 200,
			reply: ([answer = ""]) => `Thanks, that settles it. I got: ${answer}`,
		},
	],
	stop: { reason: "end_turn" },
};

// Five long questions with no description, so each question is its title,
// as some agents send them: the stepper must keep to numbers and the card to
// the chat's width.
export const askLongTurn: TurnScript = {
	name: "ask-long",
	description: "Ask five long questions",
	steps: [
		{
			after: 200,
			question: {
				message: "A few things to settle before I start.",
				schema: {
					type: "object",
					properties: {
						storage: {
							type: "string",
							title:
								"Should the settings be stored per worktree in the project's own folder, or once per project in the app's data folder so they survive removing a worktree?",
							oneOf: [
								{ const: "worktree", title: "Per worktree" },
								{ const: "project", title: "Per project" },
							],
						},
						migrate: {
							type: "boolean",
							title:
								"Do you want the existing settings migrated automatically on the first start after the update, even if that rewrites files you have edited by hand?",
						},
						names: {
							type: "string",
							title:
								"Which naming scheme should the new keys follow, given that the old keys mix camelCase with dotted paths and some plugins read them directly?",
						},
						limit: {
							type: "number",
							title:
								"How many recent entries should the history keep before the oldest ones are dropped, bearing in mind that each entry can hold a full diff?",
						},
						notes: {
							type: "string",
							title:
								"Is there anything else about the way you use settings across several machines that I should take into account while doing this?",
						},
					},
					required: ["storage", "migrate", "names"],
				},
			},
		},
		{
			after: 200,
			update: {
				sessionUpdate: "agent_message_chunk",
				content: { type: "text", text: "Thanks, I have what I need." },
			},
		},
	],
	stop: { reason: "end_turn" },
};
