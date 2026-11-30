import type { TurnScript } from "../lib/turn-script.ts";

// Pictures the demo project has: one named by its path, one linked and one
// embedded, and a name no file has.
const chunks = [
	"I drew the parse tree and saved it to `assets/tree.png`.\n\n",
	"The logo is [here](assets/logo.svg), and the pixel:\n\n",
	"![pixel](assets/pixel.png)\n\n",
	"Next I would draw `assets/lexer.png`.\n",
];

// A turn that shows images of the worktree in the chat.
export const imagesTurn: TurnScript = {
	name: "images",
	description: "Reply with images of the worktree",
	steps: chunks.map((text) => ({
		after: 150,
		update: {
			sessionUpdate: "agent_message_chunk",
			content: { type: "text", text },
		},
	})),
	stop: { reason: "end_turn" },
};
