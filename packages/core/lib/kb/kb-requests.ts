import type { CoreProtocol } from "@yaa/contracts/core-protocol";
import type { kbPickRequests, kbRequests } from "@yaa/contracts/kb-protocol";
import type { PickTarget } from "@yaa/contracts/process-control";
import type { Handlers } from "@yaa/contracts/server";
import type { Knowledge } from "./knowledge.ts";

type KbHandlers = Pick<
	Handlers<CoreProtocol>,
	keyof typeof kbRequests | keyof typeof kbPickRequests
>;

// The Knowledge section's requests: the user may do anything, so core
// passes them on to the KB process unchanged, after the system's picker for
// the two that pick.
export const createKbRequests = (
	knowledge: Knowledge,
	pick: (target: PickTarget) => Promise<string[]>,
): KbHandlers => {
	const kb = () => knowledge.client();
	return {
		"kb.spaces": (params) => kb().request("kb.spaces", params),
		"kb.grants": (params) => kb().request("kb.grants", params),
		"kb.grant": (params) => kb().request("kb.grant", params),
		"kb.space.update": (params) => kb().request("kb.space.update", params),
		"kb.facets": (params) => kb().request("kb.facets", params),
		"kb.suggestions": (params) => kb().request("kb.suggestions", params),
		"kb.suggestion.accept": (params) =>
			kb().request("kb.suggestion.accept", params),
		"kb.suggestion.dismiss": (params) =>
			kb().request("kb.suggestion.dismiss", params),
		"kb.documents": (params) => kb().request("kb.documents", params),
		"kb.document": (params) => kb().request("kb.document", params),
		"kb.document.chunks": (params) =>
			kb().request("kb.document.chunks", params),
		"kb.document.page": (params) => kb().request("kb.document.page", params),
		"kb.document.update": (params) =>
			kb().request("kb.document.update", params),
		"kb.document.delete": (params) =>
			kb().request("kb.document.delete", params),
		"kb.document.retry": (params) => kb().request("kb.document.retry", params),
		"kb.ingest.files": (params) => kb().request("kb.ingest.files", params),
		"kb.ingest.text": (params) => kb().request("kb.ingest.text", params),
		"kb.ingest.bytes": (params) => kb().request("kb.ingest.bytes", params),
		"kb.pickFiles": async ({ space }) => {
			const paths = await pick("files");
			if (paths.length === 0) return { documents: [] };
			return kb().request("kb.ingest.files", { space, paths });
		},
		"kb.pickFolder": async ({ space, mode }) => {
			const [path] = await pick("folder");
			if (path === undefined) return { source: null };
			return kb().request("kb.source.add", { path, space, mode });
		},
		"kb.facts": (params) => kb().request("kb.facts", params),
		"kb.fact.save": (params) => kb().request("kb.fact.save", params),
		"kb.fact.delete": (params) => kb().request("kb.fact.delete", params),
		"kb.fact.accept": (params) => kb().request("kb.fact.accept", params),
		"kb.search": (params) => kb().request("kb.search", params),
		"kb.sources": (params) => kb().request("kb.sources", params),
		"kb.source.add": (params) => kb().request("kb.source.add", params),
		"kb.source.remove": (params) => kb().request("kb.source.remove", params),
		"kb.source.sync": (params) => kb().request("kb.source.sync", params),
		"kb.activity": (params) => kb().request("kb.activity", params),
		"kb.models": (params) => kb().request("kb.models", params),
		"kb.model.download": (params) => kb().request("kb.model.download", params),
		"kb.model.remove": (params) => kb().request("kb.model.remove", params),
	};
};
