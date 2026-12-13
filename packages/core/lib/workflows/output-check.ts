import type { OutputField } from "@yaa/contracts/workflow";

// What is wrong with an output a step declared the fields of: an agent's
// through `workflow_output`, or a plugin step's (docs/spec/10-workflows.md,
// Steps).
export const outputProblems = (
	fields: Readonly<Record<string, OutputField>>,
	data: Record<string, unknown>,
): string[] =>
	Object.entries(fields).flatMap(([name, field]) => {
		const value = data[name];
		if (value === undefined)
			return field.optional === true ? [] : [`${name} is missing`];
		const ok =
			field.type === "list"
				? Array.isArray(value) && value.every((one) => typeof one === "string")
				: typeof value === field.type;
		if (!ok)
			return [
				`${name} must be ${field.type === "list" ? "a list of texts" : `a ${field.type}`}`,
			];
		if (field.enum !== undefined && !field.enum.includes(String(value))) {
			return [`${name} must be one of ${field.enum.join(", ")}`];
		}
		return [];
	});
