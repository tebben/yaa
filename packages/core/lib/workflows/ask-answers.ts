import type { AskView } from "@yaa/contracts/workflow-run";

const DATE = /^\d{4}-\d{2}-\d{2}$/;

// What is wrong with an answer to an Ask (docs/spec/10-workflows.md, Asks):
// a number that is not one, a date not written YYYY-MM-DD, a choice or
// worktree not among its options. Empty fields are left to the step.
export const answerProblems = (
	fields: AskView["fields"],
	values: Record<string, string>,
): string[] =>
	fields.flatMap((field) => {
		const value = values[field.id]?.trim() ?? "";
		if (value === "") return [];
		switch (field.type) {
			case "number":
				return Number.isFinite(Number(value))
					? []
					: [`${field.label} must be a number`];
			case "date":
				return DATE.test(value) && !Number.isNaN(Date.parse(value))
					? []
					: [`${field.label} must be a date as YYYY-MM-DD`];
			case "choice":
			case "worktree":
				return field.options === undefined || field.options.includes(value)
					? []
					: [`${field.label} must be one of ${field.options.join(", ")}`];
			default:
				return [];
		}
	});

// What an unanswered Ask goes on with when its time is up: each field's
// default.
export const timedOutValues = (
	fields: AskView["fields"],
): Record<string, string> =>
	Object.fromEntries(fields.map(({ id, default: value }) => [id, value ?? ""]));
