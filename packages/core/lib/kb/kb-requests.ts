import type { CoreProtocol } from "@yaa/contracts/core-protocol";
import { type GrantableReader, projectPrincipal } from "@yaa/contracts/kb";
import type { kbAppRequests, kbRequests } from "@yaa/contracts/kb-protocol";
import type { PickTarget } from "@yaa/contracts/process-control";
import type { Handlers } from "@yaa/contracts/server";
import type { KbSources } from "./kb-sources.ts";
import { type Knowledge, spaceProject } from "./knowledge.ts";

// A reader a space may be granted to.
export type KbReaderOption = Omit<GrantableReader, "granted">;

export type KbHandlers = Pick<
	Handlers<CoreProtocol>,
	keyof typeof kbRequests | keyof typeof kbAppRequests
>;

// The Knowledge section's requests: the user may do anything, so core
// passes them on to the KB process unchanged, after the system's picker for
// the two that pick; core says what sources other than folders a space can
// follow and what following one would add, and opens originals.
export const createKbRequests = (
	knowledge: Knowledge,
	pick: (target: PickTarget) => Promise<string[]>,
	sources: Pick<KbSources, "options" | "preview" | "files">,
	// Everyone a space may be granted to, but a project's own agents.
	readers: () => readonly KbReaderOption[],
	// Opens a file in the system's app for it, or shows it in its folder.
	reveal: (path: string, open: boolean) => void,
): KbHandlers => {
	const kb = () => knowledge.client();
	return {
		"kb.spaces": (params) => kb().request("kb.spaces", params),
		"kb.space.create": (params) => kb().request("kb.space.create", params),
		"kb.space.delete": (params) => kb().request("kb.space.delete", params),
		"kb.grants": (params) => kb().request("kb.grants", params),
		// Privacy follows where the reader's model runs: every reader but the
		// user is a cloud reader, so a local-only space is granted to none.
		"kb.grant": async (params) => {
			if (params.granted) {
				const { spaces } = await kb().request("kb.spaces", {});
				const space = spaces.find(({ id }) => id === params.space);
				if (space?.privacy !== "agents") {
					throw new Error(
						`${space?.name ?? params.space} is local only: no agent, bot or MCP client reads it`,
					);
				}
			}
			return kb().request("kb.grant", params);
		},
		"kb.readers": async ({ space }) => {
			const { readers: granted } = await kb().request("kb.grants", { space });
			const own = spaceProject(space);
			return {
				readers: readers()
					.filter(
						(reader) =>
							own === null || reader.principal !== projectPrincipal(own),
					)
					.filter((reader) => own === null || reader.kind !== "project")
					.map((reader) => ({
						...reader,
						granted: granted.includes(reader.principal),
					})),
			};
		},
		"kb.grant.revoke": (params) => kb().request("kb.grant.revoke", params),
		"kb.access.requests": (params) =>
			kb().request("kb.access.requests", params),
		"kb.access.answer": (params) => kb().request("kb.access.answer", params),
		"kb.contributions": (params) => kb().request("kb.contributions", params),
		"kb.source.options": async ({ space }) => ({
			options: await sources.options(space),
		}),
		"kb.files.connectors": async () => ({
			connectors: await sources.files.connectors(),
		}),
		"kb.files.folders": ({ connector }) => sources.files.folders(connector),
		"kb.space.update": (params) => kb().request("kb.space.update", params),
		"kb.facets": (params) => kb().request("kb.facets", params),
		"kb.suggestions": (params) => kb().request("kb.suggestions", params),
		"kb.suggestion.accept": (params) =>
			kb().request("kb.suggestion.accept", params),
		"kb.suggestion.dismiss": (params) =>
			kb().request("kb.suggestion.dismiss", params),
		"kb.tags.reset": (params) => kb().request("kb.tags.reset", params),
		"kb.documents": (params) => kb().request("kb.documents", params),
		"kb.document": (params) => kb().request("kb.document", params),
		"kb.document.chunks": (params) =>
			kb().request("kb.document.chunks", params),
		"kb.document.page": (params) => kb().request("kb.document.page", params),
		"kb.document.update": (params) =>
			kb().request("kb.document.update", params),
		"kb.documents.delete": (params) =>
			kb().request("kb.documents.delete", params),
		"kb.documents.move": (params) => kb().request("kb.documents.move", params),
		"kb.documents.tag": (params) => kb().request("kb.documents.tag", params),
		"kb.documents.retry": (params) =>
			kb().request("kb.documents.retry", params),
		// A web page the window opens; any other original core opens.
		"kb.document.open": async ({ id }) => {
			const { url, path } = await kb().request("kb.document.original", { id });
			if (path !== null) reveal(path, true);
			return { url };
		},
		"kb.document.reveal": async ({ id }) => {
			const { path } = await kb().request("kb.document.original", { id });
			if (path !== null) reveal(path, false);
			return {};
		},
		"kb.ingest.files": (params) => kb().request("kb.ingest.files", params),
		"kb.ingest.text": (params) => kb().request("kb.ingest.text", params),
		"kb.ingest.url": (params) => kb().request("kb.ingest.url", params),
		"kb.ingest.bytes": (params) => kb().request("kb.ingest.bytes", params),
		"kb.pickFiles": async ({ space }) => {
			const paths = await pick("files");
			if (paths.length === 0) return { documents: [] };
			return kb().request("kb.ingest.files", { space, paths });
		},
		"kb.pickFolder": async () => {
			const [path] = await pick("folder");
			return { path: path ?? null };
		},
		"kb.facts": (params) => kb().request("kb.facts", params),
		"kb.fact.save": (params) => kb().request("kb.fact.save", params),
		"kb.fact.delete": (params) => kb().request("kb.fact.delete", params),
		"kb.fact.accept": (params) => kb().request("kb.fact.accept", params),
		"kb.search": (params) => kb().request("kb.search", params),
		"kb.sources": (params) => kb().request("kb.sources", params),
		"kb.source.add": (params) => kb().request("kb.source.add", params),
		"kb.source.update": (params) => kb().request("kb.source.update", params),
		"kb.source.restore": (params) => kb().request("kb.source.restore", params),
		"kb.folder.scan": (params) => kb().request("kb.folder.scan", params),
		"kb.source.remove": (params) => kb().request("kb.source.remove", params),
		"kb.source.preview": async ({ target, filter }) => ({
			preview: await sources.preview(target, filter),
		}),
		"kb.source.sync": (params) => kb().request("kb.source.sync", params),
		"kb.activity": (params) => kb().request("kb.activity", params),
		"kb.activity.pause": (params) => kb().request("kb.activity.pause", params),
		"kb.models": (params) => kb().request("kb.models", params),
		"kb.model.download": (params) => kb().request("kb.model.download", params),
		"kb.model.default": (params) => kb().request("kb.model.default", params),
		"kb.model.remove": (params) => kb().request("kb.model.remove", params),
	};
};
