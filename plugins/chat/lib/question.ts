import type {
	QuestionAnswer,
	QuestionField,
} from "@yaa/contracts/agent-events";

// What the question form holds per field: typed text (numbers too, until
// they are sent), a yes or no, and the chosen values of a choice.
export type FieldValues = Record<string, string | boolean | string[]>;

type Values = Extract<QuestionAnswer, { action: "accept" }>["values"];

// What is picked; an empty value, as words in a choice of one leave it, is
// no pick.
const chosen = (value: FieldValues[string] | undefined): string[] =>
	Array.isArray(value)
		? value
		: typeof value === "string" && value !== ""
			? [value]
			: [];

export const isChosen = (
	value: FieldValues[string] | undefined,
	choice: string,
): boolean => chosen(value).includes(choice);

// Picks a choice; in a multiple choice, picking a chosen one unpicks it.
export const toggleChoice = (
	multiple: boolean,
	value: FieldValues[string] | undefined,
	choice: string,
): string | string[] => {
	if (!multiple) return choice;
	const current = chosen(value);
	return current.includes(choice)
		? current.filter((item) => item !== choice)
		: [...current, choice];
};

// The values to send: empty fields left out, numbers as numbers.
export const answerValues = (
	fields: readonly QuestionField[],
	values: FieldValues,
): Values => {
	const answer: Values = {};
	for (const field of fields) {
		const value = values[field.name];
		if (value === undefined || value === "") continue;
		if (field.kind === "number") {
			const number = Number(value);
			if (!Number.isNaN(number)) answer[field.name] = number;
		} else if (field.kind === "choice" && field.multiple) {
			answer[field.name] = chosen(value);
		} else answer[field.name] = value;
	}
	// The words that go with a choice, in a field of their own.
	for (const field of fields) {
		const other = field.kind === "choice" ? field.other : undefined;
		const words = other && values[other.name];
		if (other && typeof words === "string" && words !== "") {
			answer[other.name] = words;
		}
	}
	return answer;
};

// What a step of the question asks: the field's own description when it has
// one, as Claude Code writes its question there when it asks several; the
// message when there is one field; else the field's title.
export const stepText = (
	message: string,
	fields: readonly QuestionField[],
	index: number,
): string => {
	const field = fields[index];
	if (field?.description) return field.description;
	return fields.length === 1 ? message : (field?.title ?? message);
};

const filled = (value: FieldValues[string] | undefined) =>
	value !== undefined &&
	value !== "" &&
	!(Array.isArray(value) && value.length === 0);

// Whether the field has what it needs: nothing, unless it is required, then
// a value or, for a choice that takes words too, the words.
export const hasAnswer = (field: QuestionField, values: FieldValues): boolean =>
	!field.required || isFilled(field, values);

// Whether something was chosen or written for the field, required or not.
export const isFilled = (field: QuestionField, values: FieldValues): boolean =>
	filled(values[field.name]) ||
	(field.kind === "choice" &&
		field.other !== undefined &&
		filled(values[field.other.name]));

// Which steps the stepper checks: those passed, answered or not, and those
// answered ahead of the current one.
export const doneSteps = (
	fields: readonly QuestionField[],
	values: FieldValues,
	at: number,
): boolean[] =>
	fields.map((field, index) => index < at || isFilled(field, values));

// The furthest step one can go to: the first that lacks what it needs, or
// the last.
export const furthestStep = (
	fields: readonly QuestionField[],
	values: FieldValues,
): number => {
	const open = fields.findIndex((field) => !hasAnswer(field, values));
	return open < 0 ? fields.length - 1 : open;
};

// What was chosen or written for a field, as words, for the line that says
// what was answered.
export const answerWords = (
	field: QuestionField,
	values: FieldValues,
): string[] => {
	const value = values[field.name];
	const words =
		field.kind === "choice"
			? chosen(value).map(
					(choice) =>
						field.choices.find((option) => option.value === choice)?.label ??
						choice,
				)
			: field.kind === "boolean"
				? value === undefined
					? []
					: [value === true ? "Yes" : "No"]
				: typeof value === "string" && value !== ""
					? [value]
					: [];
	const other =
		field.kind === "choice" && field.other !== undefined
			? values[field.other.name]
			: undefined;
	return typeof other === "string" && other !== "" ? [...words, other] : words;
};
