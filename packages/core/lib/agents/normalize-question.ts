import type {
	QuestionAnswer,
	QuestionField,
} from "@yaa/contracts/agent-events";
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

// The suffixes of the text field an agent sends after a choice, where the
// user can answer in words: Claude Code's adapter sends `question_0` and
// `question_0_custom`, Antigravity `q1` and `q1_other`.
const OTHER_SUFFIXES = ["_custom", "_other"];

type Values = Extract<QuestionAnswer, { action: "accept" }>["values"];

// Words under a name of core's own, and the choice they go back into.
type OwnOther = { choice: string; multiple: boolean };

// A name for the words of a choice the agent sends no text field for, which
// no field of the question has.
const freeName = (choice: string, taken: ReadonlySet<string>): string => {
	let name = `${choice}_other`;
	while (taken.has(name)) name = `${name}_`;
	return name;
};

// Every choice can be answered in words, as one field with an "other" row:
// a choice and the text field the agent sends after it become one field, so
// the user sees one question, not two. A choice the agent sends no such
// field for gets one of core's own, whose words go back as a value of the
// choice, which agents take though their schema lists the values (checked
// with Copilot CLI, docs/decisions/0064-chat-questions.md).
const withOthers = (
	fields: QuestionField[],
): { fields: QuestionField[]; own: Map<string, OwnOther> } => {
	const others = new Map<string, QuestionField>();
	for (const field of fields) {
		const suffix = OTHER_SUFFIXES.find((end) => field.name.endsWith(end));
		if (field.kind === "text" && suffix !== undefined) {
			others.set(field.name.slice(0, -suffix.length), field);
		}
	}
	const taken = new Set(fields.map(({ name }) => name));
	const merged = new Set<QuestionField>();
	const own = new Map<string, OwnOther>();
	const result = fields.map((field) => {
		if (field.kind !== "choice") return field;
		const other = others.get(field.name);
		if (other === undefined) {
			const name = freeName(field.name, taken);
			taken.add(name);
			own.set(name, { choice: field.name, multiple: field.multiple });
			return { ...field, other: { name } };
		}
		merged.add(other);
		return {
			...field,
			other: {
				name: other.name,
				...(other.description ? { description: other.description } : {}),
			},
		};
	});
	return { fields: result.filter((field) => !merged.has(field)), own };
};

export type NormalizedQuestion = {
	fields: QuestionField[];
	// Names of the properties the app cannot show, so it cannot answer them.
	unsupported: string[];
	// The answer as the agent asked for it: words under a name of core's own
	// go into their choice, in place of the pick or beside the picks.
	content(values: Values): Values;
};

const contentFor =
	(own: ReadonlyMap<string, OwnOther>) =>
	(values: Values): Values => {
		const content = Object.fromEntries(
			Object.entries(values).filter(([name]) => !own.has(name)),
		);
		for (const [name, { choice, multiple }] of own) {
			const words = values[name];
			if (typeof words !== "string" || words === "") continue;
			const picked = content[choice];
			content[choice] = multiple
				? [...(Array.isArray(picked) ? picked : []), words]
				: words;
		}
		return content;
	};

export const normalizeQuestion = (schema: unknown): NormalizedQuestion => {
	const form = formSchema.safeParse(schema);
	if (!form.success) {
		return {
			fields: [],
			unsupported: ["(schema)"],
			content: (values) => values,
		};
	}
	const required = new Set(form.data.required ?? []);
	const parsedFields: QuestionField[] = [];
	const unsupported: string[] = [];
	for (const [name, raw] of Object.entries(form.data.properties ?? {})) {
		const parsed = property.safeParse(raw);
		if (parsed.success)
			parsedFields.push(field(name, parsed.data, required.has(name)));
		else unsupported.push(name);
	}
	const { fields, own } = withOthers(parsedFields);
	return { fields, unsupported, content: contentFor(own) };
};
