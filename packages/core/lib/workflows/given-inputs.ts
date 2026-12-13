import type { WorkflowDefinition } from "@yaa/contracts/workflow";
import type { InputValue } from "@yaa/contracts/workflow-run";

// What a run started by another run or by an agent has besides the text it
// was given: the project, the worktree it works in, the issues and agents
// its starter picked.
export type InputSource = {
	project: string;
	worktree: string | null;
	inputs: readonly InputValue[];
	// The starter's inputs by name, for agents of the same name.
	named: Readonly<Record<string, InputValue>>;
};

// The inputs of a run whose starter gave text for some of them
// (docs/spec/10-workflows.md, Steps: workflow.run; the workflow_run tool):
// an issue key, a change request's number, a worktree's id, text or a
// choice. The rest come from the starter, then the inputs' defaults.
export const inputsFromText = (
	definition: WorkflowDefinition,
	given: Readonly<Record<string, string>>,
	source: InputSource,
): Record<string, InputValue> => {
	const inputs: Record<string, InputValue> = {};
	for (const [name, input] of Object.entries(definition.inputs)) {
		const text = given[name]?.trim();
		switch (input.type) {
			case "project":
				inputs[name] = { kind: "project", id: source.project };
				break;
			case "worktree": {
				const id = text ?? source.worktree;
				if (id !== null && id !== "") inputs[name] = { kind: "worktree", id };
				break;
			}
			case "change":
				if (text !== undefined && text !== "") {
					inputs[name] = {
						kind: "change",
						number: Number(text.replace(/^[#!]/, "")),
					};
				}
				break;
			case "issue": {
				const known = source.inputs.find(
					(value) =>
						value.kind === "issue" &&
						(text === undefined || value.key === text),
				);
				if (known !== undefined) inputs[name] = known;
				else if (text !== undefined && text !== "") {
					inputs[name] = {
						kind: "issue",
						tracker: "",
						key: text,
						title: text,
						url: "",
					};
				}
				break;
			}
			case "agent": {
				const same = source.named[name];
				if (same?.kind === "agent") inputs[name] = same;
				break;
			}
			case "text":
			case "choice":
				if (text !== undefined) inputs[name] = { kind: "text", text };
				break;
		}
	}
	return inputs;
};
