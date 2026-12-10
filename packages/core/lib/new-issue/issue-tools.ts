import type { IssueDraft } from "@yaa/contracts/agent-events";
import {
	type CreateFieldValues,
	type IssueSummary,
	issueLabel,
	issueTrackerProtocol,
} from "@yaa/contracts/issue-tracker";
import * as z from "zod";
import { type ToolPart, text } from "../agent-tools/yaa-tools.ts";
import type { ConnectorsService } from "../connectors/connectors-service.ts";
import type { IssueDrafts } from "./issue-drafts.ts";

const INSTRUCTIONS =
	"When the user asks you to write, draft or file an issue, look for related ones with issue_search, then show your draft with issue_draft and end your turn. Only the user creates issues, from the draft's card: never create one yourself, with gh, glab or any other tool.";

const NO_TRACKER =
	"This project has no issue tracker. The user chooses one on the project's settings page, under Connectors.";

// A project's issue tracker as the tools use it.
export type DraftTracker = {
	// Where a draft would go, as its card names it.
	card(): Promise<IssueDraft["tracker"]>;
	search(query: string): Promise<readonly IssueSummary[]>;
};

type TrackerOptions = {
	connectors: Pick<ConnectorsService, "resolveIssueTracker" | "call">;
	// The connector's name, such as GitHub.
	connectorTitle(connector: string): string;
	// The tracker's fields the project's last created issue used, such as a
	// Jira project, which searches are within.
	remembered(project: string): CreateFieldValues;
};

const { requests } = issueTrackerProtocol;

// The project's tracker, or null when it has none.
export const createDraftTrackers =
	({ connectors, connectorTitle, remembered }: TrackerOptions) =>
	async (project: string): Promise<DraftTracker | null> => {
		const match = await connectors.resolveIssueTracker(project);
		if (match === null) return null;
		const { connector, repo } = match;
		const values = remembered(project);
		const call = async (method: string, params: unknown) =>
			(await connectors.call({ connector, method, params })).result;
		return {
			async card() {
				const { visibility } = requests["issues.createFields"].result.parse(
					await call("issues.createFields", { repo, values }),
				);
				return {
					name: connectorTitle(connector),
					repo: repo.fullPath,
					visibility,
				};
			},
			async search(query) {
				const { issues } = requests["issues.search"].result.parse(
					await call("issues.search", { repo, values, query }),
				);
				return issues;
			},
		};
	};

type Options = {
	drafts: IssueDrafts;
	// The project a worktree is of.
	project(worktree: string): string;
	// The project's issue prompt, from its settings page or Generated text.
	issuePrompt(project: string): string;
	tracker(project: string): Promise<DraftTracker | null>;
};

// The tools with which an agent drafts issues for the user to create
// (docs/spec/05-agents-chat.md, Issue drafts). None creates one.
export const issueTools = ({
	drafts,
	project: projectOf,
	issuePrompt,
	tracker,
}: Options): ToolPart => ({
	instructions: INSTRUCTIONS,
	register(server, { worktree, sessionId }) {
		if (sessionId === undefined) return;
		const project = projectOf(worktree);
		const found = async () => {
			const one = await tracker(project);
			if (one === null) throw new Error(NO_TRACKER);
			return one;
		};
		server.registerTool(
			"issue_search",
			{
				description:
					"Searches the open issues of the project's issue tracker, at most 10, newest first, with their keys, titles and links.",
				inputSchema: z.object({
					query: z.string().trim().min(1).describe("Words the issues contain"),
				}),
				annotations: { readOnlyHint: true },
			},
			async ({ query }) => {
				const issues = await (await found()).search(query);
				return text(
					issues.length === 0
						? "No open issue matches."
						: issues
								.map(
									({ key, title, url }) =>
										`- ${issueLabel(key)} ${title} (${url})`,
								)
								.join("\n"),
				);
			},
		);
		server.registerTool(
			"issue_draft",
			{
				description: [
					"Shows the user an issue you drafted, as a card in the chat from which they create it, edit it or discard it. It creates nothing. Write the draft as the project asks:",
					issuePrompt(project),
				].join("\n\n"),
				inputSchema: z.object({
					title: z.string().trim().min(1).describe("The issue's title"),
					body: z.string().describe("The issue's description, in markdown"),
					labels: z
						.array(z.string())
						.default([])
						.describe("Labels the repository has"),
					assignee: z
						.string()
						.optional()
						.describe("The login or name of whom to assign it to"),
					fields: z
						.record(z.string(), z.string())
						.default({})
						.describe(
							"The tracker's own fields by name, each an option's name or text, such as a Jira issue's Issue Type, Priority or Parent",
						),
					replaces: z
						.string()
						.optional()
						.describe(
							"The id of this chat's open draft that this one replaces, when the user asked for changes",
						),
				}),
			},
			async ({ assignee, ...input }) => {
				const card = await (await found()).card();
				const { id } = drafts.show(sessionId, {
					...input,
					assignee: assignee ?? null,
					tracker: card,
				});
				return text(
					`Shown to the user as issue draft ${id}. End your turn now, without repeating the draft: the user creates or discards it from its card, and what they decided comes back as your next prompt. When they ask for changes instead, call issue_draft again with replaces "${id}".`,
				);
			},
		);
	},
});
