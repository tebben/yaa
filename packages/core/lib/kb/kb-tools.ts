import { McpServer } from "@modelcontextprotocol/server";
import type { Fact, SearchResult } from "@yaa/contracts/kb";
import {
	FACT_MAX_LENGTH,
	KB_CLIENT_PRINCIPAL,
	projectPrincipal,
} from "@yaa/contracts/kb";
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

const CLIENT_INSTRUCTIONS =
	"The user's knowledge base from yaa: documents, notes and facts. Search it with kb_search before you answer from memory, and read a document with kb_get. A fact it returns is a rule to follow. Cite what you use by document and page.";

// Who reads the knowledge base through core: a project's agents and runs,
// a bot, or yaa-kb's MCP clients (docs/spec/16-knowledge-base.md, Spaces and
// grants). Each reads the spaces it owns and those granted to its
// principal, never a local-only one.
export type KbReader = {
	principal: string;
	// The spaces it reads without a grant: a project's own, a bot's scratch.
	own: readonly string[];
	// The project whose pinned facts come first in its searches.
	project: string | null;
	// Where it adds documents and proposes facts; null when it does neither.
	writesTo: string | null;
	author: string;
};

export const projectReader = (project: string, author: string): KbReader => ({
	principal: projectPrincipal(project),
	own: [projectSpace(project)],
	project,
	writesTo: projectSpace(project),
	author,
});

// What a reader does with the knowledge base: search and read what it may,
// add to its own space, and propose facts the user reviews first.
export const readerKnowledge = (knowledge: Knowledge, reader: KbReader) => {
	const kb = () => knowledge.client();
	const spaces = () => knowledge.readable(reader.principal, reader.own);
	const writable = () => {
		if (reader.writesTo === null) {
			throw new Error(`${reader.author} adds nothing to the knowledge base`);
		}
		return reader.writesTo;
	};
	return {
		spaces,
		async search(query: string, limit: number) {
			const readable = await spaces();
			const [result, { facts: pinned }] = await Promise.all([
				kb().request("kb.search", { query, spaces: readable, limit }),
				reader.project === null
					? Promise.resolve({ facts: [] })
					: kb().request("kb.facts.pinned", {
							spaces: readable,
							project: reader.project,
						}),
			]);
			return {
				result,
				text: formatSearch(result, pinned),
				found: result.passages.length + result.facts.length + pinned.length,
			};
		},
		// The document's text, or one page of it; null outside its spaces.
		async read(document: number, page: number | undefined) {
			const readable = await spaces();
			const content = await kb().request("kb.document", { id: document });
			if (!readable.includes(content.document.space)) return null;
			const body = content.blocks
				.filter((block) => page === undefined || block.page === page)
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
			return `${content.document.title}\n\n${cut}`;
		},
		async ingest(title: string, text: string) {
			const { document } = await kb().request("kb.ingest.text", {
				space: writable(),
				title,
				text,
			});
			return document;
		},
		async remember(fact: {
			title: string;
			body: string;
			forThisProject: boolean;
		}) {
			const { fact: added } = await kb().request("kb.fact.add", {
				fact: {
					space: writable(),
					title: fact.title,
					body: fact.body,
					appliesTo: {
						projects:
							fact.forThisProject && reader.project !== null
								? [reader.project]
								: [],
						paths: [],
						keywords: [],
					},
				},
				author: reader.author,
				status: "proposed",
			});
			return added.id;
		},
	};
};

// The knowledge base's tools on an MCP server
// (docs/spec/16-knowledge-base.md, Agents and plugins): kb_search and
// kb_get within the reader's spaces, and kb_remember for a reader that
// writes somewhere, whose facts wait for the user in the inbox.
export const registerKbTools = (
	server: McpServer,
	knowledge: Knowledge,
	reader: KbReader,
) => {
	const ours = readerKnowledge(knowledge, reader);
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
			text(
				(await ours.spaces()).length === 0
					? `${reader.author} may read no spaces yet. The user grants it spaces under Access on a space's page in yaa's Knowledge section.`
					: (await ours.search(query, limit ?? 8)).text,
			),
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
		async ({ document, page }) =>
			text(
				(await ours.read(document, page)) ??
					`Document ${document} is not one you may read.`,
			),
	);
	if (reader.writesTo === null) return;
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
				forThisProject: forThisProject !== false,
			});
			return text(
				`Proposed fact ${fact}. It waits in the user's inbox until they accept it.`,
			);
		},
	);
};

// The knowledge base's part of yaa's MCP server, for a worktree's agent,
// which reads as its project.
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
		registerKbTools(server, knowledge, projectReader(project, author));
	},
});

// The MCP server `yaa-kb mcp` serves to MCP clients outside yaa: the
// spaces granted to yaa-kb on their pages, read only.
export const kbClientServer = (knowledge: Knowledge): McpServer => {
	const server = new McpServer(
		{ name: "yaa-kb", version: "1.0.0" },
		{ instructions: CLIENT_INSTRUCTIONS },
	);
	registerKbTools(server, knowledge, {
		principal: KB_CLIENT_PRINCIPAL,
		own: [],
		project: null,
		writesTo: null,
		author: "yaa-kb",
	});
	return server;
};
