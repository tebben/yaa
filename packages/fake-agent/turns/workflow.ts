import { appendFileSync } from "node:fs";
import { join } from "node:path";
import type { ToolCall, TurnContext, TurnScript } from "../lib/turn-script.ts";

const say = (after: number, value: string) => ({
	after,
	update: {
		sessionUpdate: "agent_message_chunk" as const,
		content: { type: "text" as const, text: value },
	},
});

const ASKED = "call the `workflow_output` tool";

const valueFor = (name: string, kind: string): unknown => {
	const choices = /one of ([^,]+(?:, [^,]+)*?)(?:, optional)?$/.exec(kind)?.[1];
	if (choices !== undefined) return choices.split(", ")[0];
	if (kind.startsWith("a list"))
		return ["Read the code", "Change it", "Test it"];
	if (kind.startsWith("a number")) return 1;
	if (kind.startsWith("true or false")) return true;
	return name === "summary"
		? "feat: the change the plan describes"
		: `The ${name} the fake agent wrote.`;
};

// A value for each field the prompt lists as `- name (kind, one of a, b): ...`.
const output = (prompt: string) => {
	const values: Record<string, unknown> = {};
	for (const [, name, kind] of prompt.matchAll(/^- (\w+) \(([^)]*)\)/gm)) {
		if (name !== undefined && kind !== undefined)
			values[name] = valueFor(name, kind);
	}
	return values;
};

// A step that may change files leaves a line in notes.txt, so there is
// something to commit.
const work = ({ prompt, cwd }: TurnContext): ToolCall[] => {
	if (!prompt.includes("Do not change any files")) {
		appendFileSync(join(cwd, "notes.txt"), "A line from a workflow step.\n");
	}
	return prompt.includes(ASKED)
		? [{ name: "workflow_output", args: { output: output(prompt) } }]
		: [];
};

// A workflow's agent step: does the work and hands over the output it is
// asked for (docs/spec/10-workflows.md, Run context).
export const workflowTurn: TurnScript = {
	name: "workflow",
	description: "Do a workflow step and hand over its output",
	matches: (prompt) =>
		prompt.includes(ASKED) ||
		/^(The check .* failed|CI failed|Before this is pushed)/.test(prompt),
	steps: [
		say(200, "Working on it. "),
		{ after: 300, tools: work },
		say(200, "Done."),
	],
	stop: { reason: "end_turn" },
};
