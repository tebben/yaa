import type { TurnScript } from "../lib/turn-script.ts";

// Three questions in one request, as Claude Code's adapter sends several:
// each choice has its question in the description, its options their own
// descriptions and a free-text field after it.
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
			update: {
				sessionUpdate: "agent_message_chunk",
				content: { type: "text", text: "Thanks, that settles it." },
			},
		},
	],
	stop: { reason: "end_turn" },
};
