import type { CoreProtocol } from "@yaa/contracts/core-protocol";
import type { newIssueRequests } from "@yaa/contracts/new-issue";
import type { Handlers } from "@yaa/contracts/server";
import type { GeneratedText } from "../generate/generated-text.ts";
import type { NewIssueStore } from "../storage/new-issue-store.ts";

// New issue's requests (docs/spec/04-connectors.md): the form's state per
// project, and its draft by a model.
export const createNewIssueRequests = (
	store: NewIssueStore,
	generate: Pick<GeneratedText, "issueDraft">,
): Pick<Handlers<CoreProtocol>, keyof typeof newIssueRequests> => ({
	"newIssue.get": ({ project }) => store.get(project),
	"newIssue.keep": ({ project, unsent }) => {
		store.keep(project, unsent);
		return {};
	},
	"newIssue.remember": ({ project, fields }) => {
		store.remember(project, fields);
		return {};
	},
	"newIssue.draft": ({ project, ...input }) =>
		generate.issueDraft(project, input),
});
