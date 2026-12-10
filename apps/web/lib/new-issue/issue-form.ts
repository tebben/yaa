import { ConnectorError } from "@yaa/contracts/connectors";
import { errorMessage } from "@yaa/contracts/errors";
import type {
	CreateField,
	CreateFieldValue,
	CreateFieldValues,
	IssuePerson,
} from "@yaa/contracts/issue-tracker";
import type { RememberedFields } from "@yaa/contracts/new-issue";
import type { NewIssueQuote } from "@yaa/plugin-api/ui";

// What New issue holds (docs/spec/04-connectors.md, The form), and the rules
// between its fields. Pure: the controller keeps the state.

export type IssueText = { title: string; body: string };

// The single field's text as a title and a body, split at its first line
// break.
export const splitText = (text: string): IssueText => {
	const at = text.indexOf("\n");
	return at < 0
		? { title: text, body: "" }
		: { title: text.slice(0, at), body: text.slice(at + 1) };
};

// What the user typed, as a model drafts from it.
export const noteOf = ({ title, body }: IssueText) =>
	[title, body].filter((text) => text.trim() !== "").join("\n\n");

export type Drafted = IssueText & { labels: readonly string[] };

// The form after a draft: a field the user changed while it drafted keeps
// what they typed, and labels they picked stay.
export const applyDraft = (
	now: Drafted,
	started: IssueText,
	draft: Drafted,
): Drafted => ({
	title: now.title === started.title ? draft.title : now.title,
	body: now.body === started.body ? draft.body : now.body,
	labels: now.labels.length === 0 ? draft.labels : now.labels,
});

// The body with a line naming a related issue, once.
export const linkRelated = (body: string, key: string) => {
	const line = `Related: ${key}`;
	if (body.split("\n").some((text) => text.trim() === line)) return body;
	const kept = body.trimEnd();
	return kept === "" ? line : `${kept}\n\n${line}`;
};

// The issue as markdown, for Copy issue.
export const issueMarkdown = ({ title, body }: IssueText) =>
	body.trim() === "" ? `# ${title.trim()}\n` : `# ${title.trim()}\n\n${body}`;

// Where a code quote is on the host: not known yet, nowhere since its text is
// not a commit a remote has, or a permalink.
export type QuoteLink =
	| { kind: "finding" }
	| { kind: "none" }
	| { kind: "found"; commit: string; remote: string; url: string };

// A fence longer than any run of backticks in the text.
const fenceFor = (text: string) =>
	"`".repeat(
		Math.max(3, ...[...text.matchAll(/`+/g)].map(([run]) => run.length + 1)),
	);

// A quote as markdown: a block quote that names where it is from on its first
// line, then the text in a code block.
export const quoteMarkdown = (quote: NewIssueQuote, link: QuoteLink) => {
	const text = quote.text.replace(/\n+$/, "");
	const fence = fenceFor(text);
	let head: string;
	let language: string;
	if (quote.kind === "code") {
		const lines =
			quote.endLine > quote.startLine
				? `${quote.startLine}-${quote.endLine}`
				: `${quote.startLine}`;
		const where = `\`${quote.path}:${lines}\``;
		head =
			link.kind === "found"
				? `[${where}](${link.url}) · ${link.commit.slice(0, 7)}`
				: link.kind === "none"
					? `${where} · not pushed`
					: where;
		language = quote.language;
	} else {
		head =
			quote.url === undefined ? quote.title : `[${quote.title}](${quote.url})`;
		language = "text";
	}
	return [head, `${fence}${language}`, ...text.split("\n"), fence]
		.map((line) => (line === "" ? ">" : `> ${line}`))
		.join("\n");
};

// The body an issue is created with: what was written, then the quote.
export const issueBody = (body: string, quote: string) =>
	[body.trimEnd(), quote].filter((part) => part !== "").join("\n\n");

// The quote as the form shows it: its first line's link as the link's text,
// since the line under the quote says where it goes.
export const quoteShown = (quote: string) =>
	quote.replace(/^> \[(.*)\]\([^)\s]*\)/, "> $1");

const offers = (field: CreateField, value: CreateFieldValue) => {
	if (field.kind === "choice") {
		return field.options.some(({ id }) => id === value);
	}
	if (field.kind === "choices") {
		return (
			Array.isArray(value) &&
			value.every((one) => field.options.some(({ id }) => id === one))
		);
	}
	return field.kind !== "unsupported";
};

// The values the fields still offer; a Jira project or type the site no
// longer has is dropped.
export const offeredValues = (
	fields: readonly CreateField[],
	values: CreateFieldValues,
): CreateFieldValues =>
	Object.fromEntries(
		fields.flatMap((field) => {
			const value = values[field.id];
			return value !== undefined && offers(field, value)
				? [[field.id, value]]
				: [];
		}),
	);

// The remembered values of the fields that are remembered and still offer
// them.
export const rememberedValues = (
	fields: readonly CreateField[],
	remembered: CreateFieldValues,
): CreateFieldValues =>
	offeredValues(
		fields.filter((field) => field.remembered),
		remembered,
	);

// The next field that decides which fields the tracker asks for and whose
// wanted value it offers but is not settled yet, one at a time, since a Jira
// type is only offered once its project is chosen.
export const nextReread = (
	fields: readonly CreateField[],
	wanted: CreateFieldValues,
	settled: CreateFieldValues,
): CreateField | undefined =>
	fields.find((field) => {
		const value = wanted[field.id];
		return (
			field.rereads &&
			value !== undefined &&
			settled[field.id] === undefined &&
			offers(field, value)
		);
	});

// The value of each field: the one chosen, else the tracker's default.
export const fieldValues = (
	fields: readonly CreateField[],
	chosen: CreateFieldValues,
): CreateFieldValues =>
	Object.fromEntries(
		fields.flatMap((field) => {
			const value = chosen[field.id] ?? field.value;
			return value === undefined ? [] : [[field.id, value]];
		}),
	);

// The values that decide which fields the tracker asks for, to read them
// again with.
export const rereadValues = (
	fields: readonly CreateField[],
	values: CreateFieldValues,
): CreateFieldValues =>
	Object.fromEntries(
		fields.flatMap((field) => {
			const value = values[field.id];
			return field.rereads && value !== undefined ? [[field.id, value]] : [];
		}),
	);

const empty = (value: CreateFieldValue | undefined) =>
	value === undefined ||
	value === "" ||
	(Array.isArray(value) && value.length === 0);

// What stops Create: the required fields without a value, and those the
// form cannot ask for, by name.
export const blockers = (
	fields: readonly CreateField[],
	values: CreateFieldValues,
) => ({
	missing: fields
		.filter(
			(field) =>
				field.required &&
				field.kind !== "unsupported" &&
				empty(values[field.id]),
		)
		.map(({ name }) => name),
	unsupported: fields
		.filter((field) => field.required && field.kind === "unsupported")
		.map(({ name }) => name),
});

export type CreateFailure = {
	message: string;
	// Signing in to the tracker would fix it.
	signIn: boolean;
	// When a rate limit lets the tracker be asked again.
	retryAt: number | undefined;
};

// What the form says of a create that failed.
export const failureOf = (error: unknown, now: number): CreateFailure => {
	const kind = error instanceof ConnectorError ? error.kind : "error";
	const wait = error instanceof ConnectorError ? error.retryAfterMs : undefined;
	return {
		message: errorMessage(error),
		signIn: kind === "auth",
		retryAt:
			kind === "rate-limit" && wait !== undefined ? now + wait : undefined,
	};
};

const same = (a: string, b: string) =>
	a.localeCompare(b, undefined, { sensitivity: "accent" }) === 0;

// A value an agent named for a field, as the field takes it: an option by its
// name or id, several split at commas, text, or a number.
const namedValue = (
	field: CreateField,
	named: string,
): CreateFieldValue | undefined => {
	const option = (text: string) =>
		field.options.find(
			({ id, name }) => same(name, text.trim()) || id === text.trim(),
		)?.id;
	switch (field.kind) {
		case "choice":
			return option(named);
		case "choices": {
			const ids = named.split(",").map(option);
			return ids.every((id): id is string => id !== undefined)
				? ids
				: undefined;
		}
		case "text":
			return named;
		case "number": {
			const number = Number(named);
			return named.trim() === "" || Number.isNaN(number) ? undefined : number;
		}
		case "unsupported":
			return undefined;
	}
};

// The values of the fields an agent's draft names, by field id; a field or
// value the tracker does not offer is left out.
export const namedValues = (
	fields: readonly CreateField[],
	named: Readonly<Record<string, string>>,
): CreateFieldValues =>
	Object.fromEntries(
		Object.entries(named).flatMap(([name, text]) => {
			const field = fields.find((one) => same(one.name, name));
			const value = field && namedValue(field, text);
			return field === undefined || value === undefined
				? []
				: [[field.id, value]];
		}),
	);

// The labels of a draft that the repository has, as it writes them.
export const namedLabels = (
	offered: readonly string[],
	named: readonly string[],
): string[] =>
	offered.filter((label) => named.some((name) => same(name, label)));

// The id of the person a draft names by login or name, null for none.
export const namedPerson = (
	people: readonly IssuePerson[],
	named: string | null,
): string | null =>
	named === null
		? null
		: (people.find(({ id, name }) => same(id, named) || same(name, named))
				?.id ?? null);

// What stops Create, as one line.
export const blockedLine = ({
	missing,
	unsupported,
}: ReturnType<typeof blockers>) =>
	[
		missing.length > 0 && `${missing.join(", ")} needed`,
		unsupported.length > 0 && `${unsupported.join(", ")} not supported here`,
	]
		.filter((part) => part !== false)
		.join("; ");

// What the next issue starts from: the labels and assignee, and the values
// of the fields the tracker marks remembered.
export const toRemember = (
	fields: readonly CreateField[],
	values: CreateFieldValues,
	labels: readonly string[],
	assignee: string | null,
): RememberedFields => ({
	labels: [...labels],
	assignee,
	fields: Object.fromEntries(
		fields.flatMap((field) => {
			const value = values[field.id];
			return field.remembered && value !== undefined ? [[field.id, value]] : [];
		}),
	),
});
