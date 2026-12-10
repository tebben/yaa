import type {
	CreateField,
	CreateFieldValues,
} from "@yaa/contracts/issue-tracker";
import * as z from "zod";
import { type AdfNode, markdownToAdf } from "./adf.ts";

// What the New issue form asks for a Jira ticket, from Jira's create metadata
// for the chosen Jira project and issue type (docs/spec/04-connectors.md,
// docs/decisions/0118-new-issue.md).

export const PROJECT = "project";
export const ISSUE_TYPE = "issuetype";
export const PARENT = "parent";
const PRIORITY = "priority";

// Fields the form fills from its own parts: the title, body, labels and
// assignee; the reporter and links Jira fills or leaves.
const OWN_PARTS = new Set([
	"summary",
	"description",
	"labels",
	"assignee",
	"reporter",
	"attachment",
	"issuelinks",
	PROJECT,
	ISSUE_TYPE,
]);

// `createmeta/{project}/issuetypes`: the types a ticket of the project can be.
const issueTypesJson = z.object({
	issueTypes: z.array(
		z.object({
			id: z.string(),
			name: z.string(),
			subtask: z.boolean().default(false),
			hierarchyLevel: z.number().int().default(0),
		}),
	),
});

export type JiraIssueType = z.infer<
	typeof issueTypesJson
>["issueTypes"][number];

export const parseJiraIssueTypes = (raw: unknown): JiraIssueType[] =>
	issueTypesJson.parse(raw).issueTypes;

const allowedValue = z.object({
	id: z.string().optional(),
	key: z.string().optional(),
	name: z.string().optional(),
	value: z.string().optional(),
});

// `createmeta/{project}/issuetypes/{type}`: the fields of that type's create
// screen.
const fieldsJson = z.object({
	fields: z.array(
		z.object({
			fieldId: z.string(),
			name: z.string(),
			required: z.boolean(),
			hasDefaultValue: z.boolean().default(false),
			schema: z.object({
				type: z.string(),
				items: z.string().optional(),
				system: z.string().optional(),
				custom: z.string().optional(),
			}),
			allowedValues: z.array(allowedValue).optional(),
		}),
	),
});

export type JiraFieldMeta = z.infer<typeof fieldsJson>["fields"][number];

export const parseJiraFieldMeta = (raw: unknown): JiraFieldMeta[] =>
	fieldsJson.parse(raw).fields;

// How Jira Software types its Sprint field.
export const SPRINT_FIELD_TYPE = "com.pyxis.greenhopper.jira:gh-sprint";

export const isSprintField = (field: JiraFieldMeta): boolean =>
	field.schema.custom === SPRINT_FIELD_TYPE;

type Option = { id: string; name: string };

const optionOf = (value: z.infer<typeof allowedValue>): Option[] => {
	const id = value.id ?? value.key;
	return id === undefined
		? []
		: [{ id, name: value.name ?? value.value ?? value.key ?? id }];
};

// The parent's options are the open tickets one level up, such as epics for
// a story; the sprint's, the backlog and the active sprints.
export type JiraFieldChoices = {
	parents: readonly Option[];
	sprints: readonly Option[];
};

// A field of the create screen as the form asks for it, or nothing for one
// the form leaves to Jira: an optional field beyond priority, parent and
// sprint, or a required one Jira has a default for.
const fieldOf = (
	meta: JiraFieldMeta,
	choices: JiraFieldChoices,
): CreateField | undefined => {
	const base: Omit<CreateField, "kind" | "options"> = {
		id: meta.fieldId,
		name: meta.name,
		required: meta.required,
		rereads: false,
		remembered: false,
		placement: "row",
	};
	const allowed = (meta.allowedValues ?? []).flatMap(optionOf);
	if (meta.fieldId === PARENT) {
		return {
			...base,
			kind: "choice",
			options: [...choices.parents],
			remembered: true,
		};
	}
	if (isSprintField(meta)) {
		return {
			...base,
			kind: "choice",
			options: [{ id: "", name: "Backlog" }, ...choices.sprints],
			value: "",
			remembered: true,
		};
	}
	if (meta.fieldId === PRIORITY) {
		return { ...base, kind: "choice", options: allowed };
	}
	if (!meta.required || meta.hasDefaultValue) return undefined;
	const kind: CreateField["kind"] =
		meta.allowedValues !== undefined
			? meta.schema.type === "array"
				? "choices"
				: "choice"
			: meta.schema.type === "string"
				? "text"
				: meta.schema.type === "number"
					? "number"
					: "unsupported";
	return { ...base, kind, options: allowed };
};

// The fields the form shows for a Jira ticket: the Jira project and the
// issue type, which read the fields again when changed, then the type's.
export const jiraCreateFields = ({
	projects,
	project,
	types,
	type,
	meta,
	choices,
}: {
	projects: readonly Option[];
	project: string;
	types: readonly JiraIssueType[];
	type: string;
	meta: readonly JiraFieldMeta[];
	choices: JiraFieldChoices;
}): CreateField[] => [
	{
		id: PROJECT,
		name: "Jira project",
		required: true,
		kind: "choice",
		options: [...projects],
		value: project,
		rereads: true,
		remembered: true,
		placement: "chip",
	},
	{
		id: ISSUE_TYPE,
		name: "Type",
		required: true,
		kind: "choice",
		options: types.map(({ id, name }) => ({ id, name })),
		value: type,
		rereads: true,
		remembered: true,
		placement: "row",
	},
	...meta
		.filter(({ fieldId }) => !OWN_PARTS.has(fieldId))
		.flatMap((field) => fieldOf(field, choices) ?? []),
];

// The types a new ticket can take; a subtask needs a ticket to sit under,
// which the form does not ask for.
export const creatableTypes = (
	types: readonly JiraIssueType[],
): JiraIssueType[] => types.filter(({ subtask }) => !subtask);

// The type chosen; with none chosen, the first at the story level, else the
// first. A chosen type the project lacks is none, never another.
export const chosenType = (
	types: readonly JiraIssueType[],
	wanted: string | undefined,
): JiraIssueType | undefined =>
	wanted !== undefined
		? types.find(({ id }) => id === wanted)
		: (types.find(({ hierarchyLevel }) => hierarchyLevel === 0) ?? types[0]);

// The names of the types one level above `type`, whose tickets can be its
// parent; none for the top level.
export const parentTypeNames = (
	types: readonly JiraIssueType[],
	type: JiraIssueType,
): string[] =>
	types
		.filter(({ hierarchyLevel }) => hierarchyLevel === type.hierarchyLevel + 1)
		.map(({ name }) => name);

const quoted = (text: string) =>
	`"${text.replaceAll("\\", "\\\\").replaceAll('"', '\\"')}"`;

// The open tickets that can be a new ticket's parent.
export const parentJql = (project: string, typeNames: readonly string[]) =>
	`project = ${quoted(project)} AND issuetype in (${typeNames.map(quoted).join(", ")}) AND statusCategory != Done ORDER BY created DESC`;

// Characters Lucene reads as operators in a text search; a title's words
// are looked for as words.
const LUCENE_SPECIAL = /[+\-&|!(){}[\]^~*?\\:"/]/g;

// Open tickets whose text matches the title, newest first; undefined when
// no word is left to look for.
export const similarJql = (
	query: string,
	project: string | undefined,
): string | undefined => {
	const words = query.replace(LUCENE_SPECIAL, " ").replace(/\s+/g, " ").trim();
	if (words === "") return undefined;
	return [
		`text ~ ${quoted(words)}`,
		"statusCategory != Done",
		...(project === undefined ? [] : [`project = ${quoted(project)}`]),
	]
		.join(" AND ")
		.concat(" ORDER BY created DESC");
};

type JiraFieldValue =
	| string
	| number
	| { id: string }
	| { key: string }
	| { accountId: string }
	| Array<{ id: string }>
	| AdfNode
	| string[];

// The body of `POST /rest/api/3/issue`: the form's parts and its fields'
// values, each in the shape its kind takes. An empty choice, such as the
// backlog for the sprint, is left out.
export const jiraCreatePayload = ({
	fields,
	sprintField,
	title,
	body,
	labels,
	assignee,
	values,
}: {
	fields: readonly CreateField[];
	sprintField: string | undefined;
	title: string;
	body: string;
	labels: readonly string[];
	assignee: string | null;
	values: CreateFieldValues;
}): { fields: Record<string, JiraFieldValue> } => {
	const own: Record<string, JiraFieldValue> = {
		summary: title,
		description: markdownToAdf(body),
		...(labels.length === 0 ? {} : { labels: [...labels] }),
		...(assignee === null ? {} : { assignee: { accountId: assignee } }),
	};
	const chosen = fields.flatMap(({ id, kind }): [string, JiraFieldValue][] => {
		const value = values[id];
		if (value === undefined || value === "") return [];
		if (id === PROJECT) return [[id, { key: String(value) }]];
		if (id === PARENT) return [[id, { key: String(value) }]];
		if (id === sprintField) return [[id, Number(value)]];
		switch (kind) {
			case "choice":
				return [[id, { id: String(value) }]];
			case "choices":
				return [
					[
						id,
						(Array.isArray(value) ? value : [String(value)]).map((one) => ({
							id: one,
						})),
					],
				];
			case "number":
				return [[id, Number(value)]];
			case "text":
				return [[id, String(value)]];
			default:
				return [];
		}
	});
	return { fields: { ...own, ...Object.fromEntries(chosen) } };
};
