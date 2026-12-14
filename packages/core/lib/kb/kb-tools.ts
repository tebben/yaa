import { McpServer } from "@modelcontextprotocol/server";
import type { KbRecall } from "@yaa/contracts/agent-events";
import type {
	Fact,
	KbDocument,
	Passage,
	SearchResult,
} from "@yaa/contracts/kb";
import {
	FACT_MAX_LENGTH,
	KB_CLIENT_PRINCIPAL,
	projectPrincipal,
} from "@yaa/contracts/kb";
import * as z from "zod";
import { type ToolPart, text } from "../agent-tools/yaa-tools.ts";
import { type Knowledge, projectSpace } from "./knowledge.ts";

const CITE =
	"Cite what you use with its token exactly as given, in square brackets, such as [kb:12 p.3] or [fact:4]; yaa shows each as a link to its source.";

const INSTRUCTIONS = `The user keeps a knowledge base of documents, notes and facts that are not in this repository: company rules, how to deploy, specs, decisions. Before you plan a task, call kb_search with its subject; a fact it returns is a rule you must follow. ${CITE} When you learn a rule the user will want followed again, propose it with kb_remember; the user reviews it first.`;

// The token an agent cites a passage or a fact by: `[kb:12]`,
// `[kb:12 p.3]`, `[kb:12 p.3-4]` or `[fact:4]`
// (docs/spec/05-agents-chat.md, Knowledge recall).
export const passageToken = (
	document: number,
	from: number | null,
	to: number | null,
) =>
	from === null
		? `[kb:${document}]`
		: from === to || to === null
			? `[kb:${document} p.${from}]`
			: `[kb:${document} p.${from}-${to}]`;

export const factToken = (fact: number) => `[fact:${fact}]`;

const factText = (fact: Fact) =>
	`- ${factToken(fact.id)} ${fact.title} (space ${fact.space})\n  ${fact.body.replace(/\n/g, "\n  ")}`;

// How much of a passage or page a recall card shows.
const RECALL_TEXT = 400;
const clip = (text: string) =>
	text.length > RECALL_TEXT ? `${text.slice(0, RECALL_TEXT).trimEnd()}…` : text;

// The facts a search shows: those pinned to the project, then those it
// found.
const factsOf = (result: SearchResult, pinned: readonly Fact[]) => {
	const shown = new Set(pinned.map((fact) => fact.id));
	return [
		...pinned,
		...result.facts
			.map((hit) => hit.fact)
			.filter((fact) => !shown.has(fact.id)),
	];
};

// The answer to kb_search as the agent reads it: facts, then passages with
// their citation token and the text around them.
export const formatSearch = (result: SearchResult, pinned: readonly Fact[]) => {
	const facts = factsOf(result, pinned);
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
					return `- ${passageToken(hit.document.id, hit.pageFrom, hit.pageTo)} ${where}\n  ${body.replace(/\n/g, "\n  ")}`;
				})
				.join("\n")}`,
		);
	}
	return parts.length === 0 ? "Nothing found." : parts.join("\n\n");
};

const MAX_DOCUMENT_CHARS = 30_000;

const CLIENT_INSTRUCTIONS = `The user's knowledge base from yaa: documents, notes and facts. Search it with kb_search before you answer from memory, and read a document with kb_get. A fact it returns is a rule to follow. ${CITE}`;

// What a search gave, as recall cards; null when it found nothing.
export const searchRecall = (
	query: string,
	result: SearchResult,
	pinned: readonly Fact[],
	spaceName: (space: string) => string,
): KbRecall | null => {
	const items: KbRecall["items"] = [
		...factsOf(result, pinned).map((fact) => ({
			kind: "fact" as const,
			token: factToken(fact.id),
			fact: fact.id,
			title: fact.title,
			body: clip(fact.body),
			space: fact.space,
			spaceName: spaceName(fact.space),
		})),
		...result.passages.map((hit: Passage) => ({
			kind: "passage" as const,
			token: passageToken(hit.document.id, hit.pageFrom, hit.pageTo),
			document: hit.document.id,
			title: hit.document.title,
			documentKind: hit.document.kind,
			space: hit.document.space,
			spaceName: spaceName(hit.document.space),
			headingPath: hit.headingPath,
			pageFrom: hit.pageFrom,
			pageTo: hit.pageTo,
			text: clip(hit.snippet.text),
			sourceUri: hit.document.sourceUri,
		})),
	];
	return items.length === 0
		? null
		: { type: "kbRecall", tool: "kb_search", query, items };
};

// What a read gave, as one recall card.
export const readRecall = (
	document: KbDocument,
	page: number | null,
	text: string,
	spaceName: string,
): KbRecall => ({
	type: "kbRecall",
	tool: "kb_get",
	query: null,
	items: [
		{
			kind: "passage",
			token: passageToken(document.id, page, page),
			document: document.id,
			title: document.title,
			documentKind: document.kind,
			space: document.space,
			spaceName,
			headingPath: [],
			pageFrom: page,
			pageTo: page,
			text: clip(text),
			sourceUri: document.sourceUri,
		},
	],
});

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
	// Space names for recall cards.
	const names = async () => {
		const { spaces: all } = await kb().request("kb.spaces", {});
		const byId = new Map(all.map((space) => [space.id, space.name]));
		return (space: string) => byId.get(space) ?? space;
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
				recall: searchRecall(query, result, pinned, await names()),
			};
		},
		// The document's text, or one page of it, and its recall card; null
		// outside its spaces.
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
			const token = passageToken(document, page ?? null, page ?? null);
			return {
				text: `${token} ${content.document.title}\n\n${cut}`,
				recall: readRecall(
					content.document,
					page ?? null,
					body,
					(await names())(content.document.space),
				),
			};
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
// writes somewhere, whose facts wait for the user in the inbox. What the
// first two find goes to `recall`, for a chat to show.
export const registerKbTools = (
	server: McpServer,
	knowledge: Knowledge,
	reader: KbReader,
	recall: (event: KbRecall) => void,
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
		async ({ query, limit }) => {
			if ((await ours.spaces()).length === 0) {
				return text(
					`${reader.author} may read no spaces yet. The user lets it read a space under Who reads it, in the space's Settings in yaa's Knowledge section.`,
				);
			}
			const found = await ours.search(query, limit ?? 8);
			if (found.recall !== null) recall(found.recall);
			return text(found.text);
		},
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
		async ({ document, page }) => {
			const read = await ours.read(document, page);
			if (read === null) {
				return text(`Document ${document} is not one you may read.`);
			}
			recall(read.recall);
			return text(read.text);
		},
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
// which reads as its project; what it recalls shows in its chat.
export const kbTools = ({
	knowledge,
	locate,
	recall,
}: {
	knowledge: Knowledge;
	// The worktree's project and a name for its agent as an author.
	locate(worktree: string): { project: string; author: string };
	recall(sessionId: string, event: KbRecall): void;
}): ToolPart => ({
	instructions: INSTRUCTIONS,
	register(server, { worktree, sessionId }) {
		const { project, author } = locate(worktree);
		registerKbTools(
			server,
			knowledge,
			projectReader(project, author),
			(event) => recall(sessionId, event),
		);
	},
});

// The MCP server `yaa-kb mcp` serves to MCP clients outside yaa: the
// spaces granted to yaa-kb on their pages, read only.
export const kbClientServer = (knowledge: Knowledge): McpServer => {
	const server = new McpServer(
		{ name: "yaa-kb", version: "1.0.0" },
		{ instructions: CLIENT_INSTRUCTIONS },
	);
	registerKbTools(
		server,
		knowledge,
		{
			principal: KB_CLIENT_PRINCIPAL,
			own: [],
			project: null,
			writesTo: null,
			author: "yaa-kb",
		},
		() => undefined,
	);
	return server;
};
