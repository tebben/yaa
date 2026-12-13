import {
	type WorkflowCatalog,
	type WorkflowDefinition,
	workflowDefinition,
} from "@yaa/contracts/workflow";
import { workflowGuide } from "./workflow-guide.ts";

// The workflow in the model's reply: the JSON object it wrote, from its
// first brace to its last, so a line before or after it does no harm.
export const replyWorkflow = (reply: string): WorkflowDefinition => {
	const first = reply.indexOf("{");
	const last = reply.lastIndexOf("}");
	if (first < 0 || last < first) {
		throw new Error("The model did not reply with a workflow");
	}
	let data: unknown;
	try {
		data = JSON.parse(reply.slice(first, last + 1));
	} catch {
		throw new Error("The model's workflow is not valid JSON");
	}
	const parsed = workflowDefinition.safeParse(data);
	if (!parsed.success) {
		throw new Error(
			`The model's workflow does not fit the schema: ${parsed.error.issues
				.slice(0, 3)
				.map(({ path, message }) => `${path.join(".")}: ${message}`)
				.join("; ")}`,
		);
	}
	return parsed.data;
};

// A change to the workflow the workflow model drafts from what the user
// typed (docs/spec/10-workflows.md, The editor), to keep or drop. Its id
// stays, as the file is named by it.
export const draftChange = async (
	ask: (facts: string) => Promise<string>,
	catalog: WorkflowCatalog,
	definition: WorkflowDefinition,
	request: string,
): Promise<WorkflowDefinition> => {
	const reply = await ask(
		[
			workflowGuide(catalog),
			`The workflow:\n${JSON.stringify(definition, null, "\t")}`,
			`The request:\n${request}`,
		].join("\n\n"),
	);
	return { ...replyWorkflow(reply), id: definition.id };
};
