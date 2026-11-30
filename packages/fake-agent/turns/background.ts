import type { TurnScript, TurnStep } from "../lib/turn-script.ts";

const state = (value: "idle" | "running") => ({
	type: "system",
	subtype: "session_state_changed",
	state: value,
});
const tasks = (...descriptions: string[]) => ({
	type: "system",
	subtype: "background_tasks_changed",
	tasks: descriptions.map((description, index) => ({
		task_id: `task-${index}`,
		task_type: "local_bash",
		description,
	})),
});

// What an agent with nothing left to do says.
export const quiet = [tasks(), state("idle")];

const say = (after: number, text: string): TurnStep => ({
	after,
	update: {
		sessionUpdate: "agent_message_chunk",
		content: { type: "text", text },
	},
});

// A turn that ends while a command runs on in the background, and the agent
// going on by itself once the command is done, as Claude Code reports both.
export const backgroundTurn: TurnScript = {
	name: "background",
	description: "Wait for a background command, then go on",
	steps: [
		{ after: 100, claude: state("running") },
		{ after: 300, claude: tasks("Run the smoke test") },
		say(300, "The smoke test runs in the background. I'll go on after it."),
		{ after: 200, claude: state("idle") },
	],
	stop: { reason: "end_turn" },
	later: [
		{ after: 8000, claude: tasks() },
		{ after: 100, claude: state("running") },
		say(3000, "The smoke test passed."),
		{ after: 200, claude: state("idle") },
	],
};
