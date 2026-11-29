import type { TurnScript } from "../lib/turn-script.ts";

// A short plain reply, as a model gives for generated text: set a task's
// prompt in settings to `/reply` to try it.
export const replyTurn: TurnScript = {
	name: "reply",
	description: "Reply with one short line",
	steps: [
		{
			after: 400,
			update: {
				sessionUpdate: "agent_message_chunk",
				content: { type: "text", text: "Add generated text" },
			},
		},
	],
	stop: { reason: "end_turn" },
};
