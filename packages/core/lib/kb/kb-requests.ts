import type { CoreProtocol } from "@yaa/contracts/core-protocol";
import type { kbRequests } from "@yaa/contracts/kb-protocol";
import type { Handlers } from "@yaa/contracts/server";
import type { Knowledge } from "./knowledge.ts";

type KbHandlers = Pick<Handlers<CoreProtocol>, keyof typeof kbRequests>;

// The Knowledge section's requests: the user may do anything, so core
// passes them on to the KB process unchanged.
export const createKbRequests = (knowledge: Knowledge): KbHandlers => {
	const kb = () => knowledge.client();
	return {
		"kb.spaces": (params) => kb().request("kb.spaces", params),
		"kb.grants": (params) => kb().request("kb.grants", params),
		"kb.grant": (params) => kb().request("kb.grant", params),
		"kb.documents": (params) => kb().request("kb.documents", params),
		"kb.document": (params) => kb().request("kb.document", params),
		"kb.document.update": (params) =>
			kb().request("kb.document.update", params),
		"kb.document.delete": (params) =>
			kb().request("kb.document.delete", params),
		"kb.document.retry": (params) => kb().request("kb.document.retry", params),
		"kb.ingest.files": (params) => kb().request("kb.ingest.files", params),
		"kb.ingest.text": (params) => kb().request("kb.ingest.text", params),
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
	};
};
