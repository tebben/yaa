// New issue (docs/spec/04-connectors.md): what core keeps of the form for
// each project and the draft it has a model write. Part of the core protocol.
import * as z from "zod";
import { createFieldValues } from "./issue-tracker.ts";
import {
	type GenerateOverride,
	readGenerateOverride,
} from "./lib/generate-override.ts";

// What the form's fields hold besides the text: chosen labels, the
// assignee's id and the tracker's own fields by id.
const formFields = {
	labels: z.array(z.string()).default([]),
	assignee: z.string().nullable().default(null),
	fields: createFieldValues.default({}),
};

// A project's unsent issue, restored when the form opens again. `note` is
// what the user typed before a model drafted, for Back to my note, and
// `draftedBy` that model; `quote` is the selection or log the form was
// opened with.
export const unsentIssue = z.object({
	title: z.string(),
	body: z.string(),
	note: z.string().nullable().default(null),
	draftedBy: z.string().nullable().default(null),
	quote: z.string().default(""),
	...formFields,
});
export type UnsentIssue = z.infer<typeof unsentIssue>;

// The field values a project's last created issue used, offered "as last
// time" on the next one.
export const rememberedFields = z.object(formFields);
export type RememberedFields = z.infer<typeof rememberedFields>;

// An open issue of the tracker like the one being written.
export const similarIssue = z.object({ key: z.string(), title: z.string() });

export const newIssueRequests = {
	// The project's unsent issue and remembered fields, each null when it has
	// none.
	"newIssue.get": {
		params: z.object({ project: z.string() }),
		result: z.object({
			unsent: unsentIssue.nullable(),
			remembered: rememberedFields.nullable(),
		}),
	},
	// Keeps the project's unsent issue in place of the one before; null
	// discards it.
	"newIssue.keep": {
		params: z.object({ project: z.string(), unsent: unsentIssue.nullable() }),
		result: z.object({}),
	},
	// Keeps the fields of an issue just created for the next one.
	"newIssue.remember": {
		params: z.object({ project: z.string(), fields: rememberedFields }),
		result: z.object({}),
	},
	// A title, body and labels a model drafts from the note with the
	// project's issue model and prompt. The labels are only ones of `labels`,
	// the repository's.
	"newIssue.draft": {
		params: z.object({
			project: z.string(),
			note: z.string(),
			quote: z.string().default(""),
			labels: z.array(z.string()).default([]),
			similar: z.array(similarIssue).default([]),
		}),
		result: z.object({
			title: z.string(),
			body: z.string(),
			labels: z.array(z.string()),
		}),
	},
};

export type IssueDrafting = GenerateOverride & { templates: boolean };

// A project's issue model and prompt, and whether its repository's issue
// templates go with the prompt, which they do unless switched off.
export const readIssueDrafting = (
	config: Readonly<Record<string, unknown>>,
): IssueDrafting => ({
	...readGenerateOverride(config, "issue"),
	templates: config["issue.templates"] !== false,
});
