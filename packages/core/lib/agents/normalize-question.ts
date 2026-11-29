import type { QuestionField } from "@yaa/contracts/agent-events";
import * as z from "zod";

// The parts of an ACP form elicitation's JSON Schema the app can ask for:
// text, numbers, yes or no, and one or several of a list of choices
// (docs/decisions/0014-acp-coverage.md). The schema comes from the agent, so
// it is parsed here rather than trusted.

const option = z.object({
	const: z.string(),
	title: z.string(),
	description: z.string().nullish(),
});
const described = {
	title: z.string().nullish(),
	description: z.string().nullish(),
};

const property = z.discriminatedUnion("type", [
	z.object({
		type: z.literal("string"),
		...described,
		enum: z.array(z.string()).nullish(),
		oneOf: z.array(option).nullish(),
	}),
	z.object({ type: z.literal("number"), ...described }),
	z.object({ type: z.literal("integer"), ...described }),
	z.object({ type: z.literal("boolean"), ...described }),
	z.object({
		type: z.literal("array"),
		...described,
		items: z.union([
			z.object({ enum: z.array(z.string()) }),
			z.object({ anyOf: z.array(option) }),
		]),
	}),
]);

const formSchema = z.object({
	properties: z.record(z.string(), z.unknown()).optional(),
	required: z.array(z.string()).nullish(),
});

type Choice = { value: string; label: string; description?: string };

const fromEnum = (values: string[]): Choice[] =>
	values.map((value) => ({ value, label: value }));
const fromOptions = (options: z.infer<typeof option>[]): Choice[] =>
	options.map(({ const: value, title, description }) => ({
		value,
		label: title,
		...(description ? { description } : {}),
	}));

const field = (
	name: string,
	schema: z.infer<typeof property>,
	required: boolean,
): QuestionField => {
	const base = {
		name,
		title: schema.title ?? name,
		...(schema.description ? { description: schema.description } : {}),
		required,
	};
	switch (schema.type) {
		case "string": {
			const choices = schema.oneOf
				? fromOptions(schema.oneOf)
				: schema.enum && fromEnum(schema.enum);
			return choices
				? { kind: "choice", ...base, multiple: false, choices }
				: { kind: "text", ...base };
		}
		case "number":
		case "integer":
			return { kind: "number", ...base, integer: schema.type === "integer" };
		case "boolean":
			return { kind: "boolean", ...base };
		case "array":
			return {
				kind: "choice",
				...base,
				multiple: true,
				choices:
					"enum" in schema.items
						? fromEnum(schema.items.enum)
						: fromOptions(schema.items.anyOf),
			};
	}
};

// The suffix of the text field Claude Code's adapter sends after each choice,
// where the user can answer in words: `question_0` and `question_0_custom`.
const OTHER_SUFFIX = "_custom";

// A choice and the text field that follows it as its "other" become one
// field, so the user sees one question, not two.
const withOthers = (fields: QuestionField[]): QuestionField[] => {
	const others = new Map<string, QuestionField>();
	for (const field of fields) {
		if (field.kind === "text" && field.name.endsWith(OTHER_SUFFIX)) {
			others.set(field.name.slice(0, -OTHER_SUFFIX.length), field);
		}
	}
	const merged = new Set<QuestionField>();
	const result = fields.map((field) => {
		const other = others.get(field.name);
		if (field.kind !== "choice" || other === undefined) return field;
		merged.add(other);
		return {
			...field,
			other: {
				name: other.name,
				...(other.description ? { description: other.description } : {}),
			},
		};
	});
	return result.filter((field) => !merged.has(field));
};

export type NormalizedQuestion = {
	fields: QuestionField[];
	// Names of the properties the app cannot show, so it cannot answer them.
	unsupported: string[];
};

export const normalizeQuestion = (schema: unknown): NormalizedQuestion => {
	const form = formSchema.safeParse(schema);
	if (!form.success) return { fields: [], unsupported: ["(schema)"] };
	const required = new Set(form.data.required ?? []);
	const fields: QuestionField[] = [];
	const unsupported: string[] = [];
	for (const [name, raw] of Object.entries(form.data.properties ?? {})) {
		const parsed = property.safeParse(raw);
		if (parsed.success)
			fields.push(field(name, parsed.data, required.has(name)));
		else unsupported.push(name);
	}
	return { fields: withOthers(fields), unsupported };
};
