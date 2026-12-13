import type { Fact, SearchResult } from "@yaa/contracts/kb";
import { FACT_MAX_LENGTH } from "@yaa/contracts/kb";
import * as z from "zod";
import { type ToolPart, text } from "../agent-tools/yaa-tools.ts";
import { type Knowledge, projectSpace } from "./knowledge.ts";

const INSTRUCTIONS =
	"The user keeps a knowledge base of documents, notes and facts that are not in this repository: company rules, how to deploy, specs, decisions. Before you plan a task, call kb_search with its subject; a fact it returns is a rule you must follow. Cite what you use from it by document and page. When you learn a rule the user will want followed again, propose it with kb_remember; the user reviews it first.";

const page = (from: number | null, to: number | null) =>
	from === null
		? ""
		: from === to || to === null
			? `, p. ${from}`
			: `, pp. ${from}-${to}`;

const factText = (fact: Fact) =>
	`- ${fact.title} (fact ${fact.id}, space ${fact.space})\n  ${fact.body.replace(/\n/g, "\n  ")}`;

// The answer to kb_search as the agent reads it: facts, then passages with
// their citation and the text around them.
export const formatSearch = (result: SearchResult, pinned: readonly Fact[]) => {
	const shown = new Set(pinned.map((fact) => fact.id));
	const facts = [
		...pinned,
		...result.facts
			.map((hit) => hit.fact)
			.filter((fact) => !shown.has(fact.id)),
	];
	const parts: string[] = [];
	if (facts.length > 0) {
		parts.push(`Facts to follow:\n${facts.map(factText).join("\n")}`);
	}
	if (result.passages.length > 0) {
		parts.push(
			`Passages:\n${result.passages
				.map((hit) => {
					const where = [hit.document.title, ...hit.headingPath].join(" › ");
					const body = [hit.before, hit.snippet.text, hit.after]
						.filter((part) => part !== null)
						.join("\n");
					return `- [document ${hit.document.id}${page(hit.pageFrom, hit.pageTo)}] ${where}\n  ${body.replace(/\n/g, "\n  ")}`;
				})
				.join("\n")}`,
		);
	}
	return parts.length === 0 ? "Nothing found." : parts.join("\n\n");
};

const MAX_DOCUMENT_CHARS = 30_000;

// What a project's agents and workflow runs do with the knowledge base: read
// what the project may read, never a local-only space; add to its own space;
// propose facts the user reviews first.
export const projectKnowledge = (knowledge: Knowledge, project: string) => {
	const kb = () => knowledge.client();
	return {
		async search(query: string, limit: number) {
			const spaces = await knowledge.readable(project);
			const [result, { facts: pinned }] = await Promise.all([
				kb().request("kb.search", { query, spaces, limit }),
				kb().request("kb.facts.pinned", { spaces, project }),
			]);
			return {
				text: formatSearch(result, pinned),
				found: result.passages.length + result.facts.length + pinned.length,
			};
		},
		async ingest(title: string, text: string) {
			const { document } = await kb().request("kb.ingest.text", {
				space: projectSpace(project),
				title,
				text,
			});
			return document;
		},
		async remember(fact: {
			title: string;
			body: string;
			author: string;
			forThisProject: boolean;
		}) {
			const { fact: added } = await kb().request("kb.fact.add", {
				fact: {
					space: projectSpace(project),
					title: fact.title,
					body: fact.body,
					appliesTo: {
						projects: fact.forThisProject ? [project] : [],
						paths: [],
						keywords: [],
					},
				},
				author: fact.author,
				status: "proposed",
			});
			return added.id;
		},
	};
};

// The knowledge base's tools on yaa's MCP server
// (docs/spec/16-knowledge-base.md, Agents and plugins). A worktree's agent
// reads its project's space and the spaces granted to the project, never a
// local-only one; what it remembers waits for the user in the inbox.
export const kbTools = ({
	knowledge,
	locate,
}: {
	knowledge: Knowledge;
	// The worktree's project and a name for its agent as an author.
	locate(worktree: string): { project: string; author: string };
}): ToolPart => ({
	instructions: INSTRUCTIONS,
	register(server, { worktree }) {
		const { project, author } = locate(worktree);
		const kb = () => knowledge.client();
		const ours = projectKnowledge(knowledge, project);
		server.registerTool(
			"kb_search",
			{
				description:
					"Searches the user's knowledge base by keywords. Returns the facts that apply first, then passages with their document, page and section.",
				inputSchema: z.object({
					query: z.string().min(1).describe("Keywords, in any language"),
					limit: z.number().int().min(1).max(30).optional(),
				}),
				annotations: { readOnlyHint: true },
			},
			async ({ query, limit }) =>
				text((await ours.search(query, limit ?? 8)).text),
		);
		server.registerTool(
			"kb_get",
			{
				description:
					"Reads a document of the knowledge base found by kb_search: its extracted text, or one page of it.",
				inputSchema: z.object({
					document: z.number().int().describe("The document's number"),
					page: z.number().int().min(1).optional(),
				}),
				annotations: { readOnlyHint: true },
			},
			async ({ document, page: only }) => {
				const spaces = await knowledge.readable(project);
				const content = await kb().request("kb.document", { id: document });
				if (!spaces.includes(content.document.space)) {
					return text(`Document ${document} is not one you may read.`);
				}
				const body = content.blocks
					.filter((block) => only === undefined || block.page === only)
					.map((block) =>
						block.type === "heading"
							? `${"#".repeat(block.level)} ${block.text}`
							: block.text,
					)
					.join("\n\n");
				const cut =
					body.length > MAX_DOCUMENT_CHARS
						? `${body.slice(0, MAX_DOCUMENT_CHARS)}\n\n[cut; read one page at a time]`
						: body;
				return text(`${content.document.title}\n\n${cut}`);
			},
		);
		server.registerTool(
			"kb_remember",
			{
				description:
					"Proposes a fact for the knowledge base: a short rule or piece of knowledge the user wants agents to get right next time. The user accepts or edits it before it counts.",
				inputSchema: z.object({
					title: z.string().min(1).max(200),
					body: z.string().min(1).max(FACT_MAX_LENGTH).describe("Markdown"),
					forThisProject: z
						.boolean()
						.optional()
						.describe("Offer it to this project's chats; true by default"),
				}),
			},
			async ({ title, body, forThisProject }) => {
				const fact = await ours.remember({
					title,
					body,
					author,
					forThisProject: forThisProject !== false,
				});
				return text(
					`Proposed fact ${fact}. It waits in the user's inbox until they accept it.`,
				);
			},
		);
	},
});
