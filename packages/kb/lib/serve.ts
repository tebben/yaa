import { join } from "node:path";
import { kbProtocol } from "@yaa/contracts/kb-protocol";
import { createLogger, errorData } from "@yaa/contracts/log";
import type { Port } from "@yaa/contracts/protocol";
import { createServer } from "@yaa/contracts/server";
import { type KnowledgeBase, openKnowledgeBase } from "./knowledge-base.ts";
import { createModels } from "./models/models.ts";

// A project's agents as a principal of a grant.
const PROJECT = "project:";

// Serves the KB to the core over its port. `kb.open` comes first; anything
// before it fails.
export const serveKnowledgeBase = (port: Port) => {
	let kb: KnowledgeBase | undefined;
	const opened = (): KnowledgeBase => {
		if (kb === undefined) throw new Error("The knowledge base is not open");
		return kb;
	};
	const server = createServer(
		kbProtocol,
		{
			"kb.open": ({ dir, spaces, vecExtension }) => {
				kb ??= openKnowledgeBase({
					dir,
					vecExtension,
					models: createModels({
						dir: join(dir, "models"),
						onChange: () => server.emit("kb.changed", { what: "models" }),
					}),
					spaces,
					onChange: (change) => server.emit("kb.changed", change),
					onError: (message, error) => log.error(message, errorData(error)),
				});
				log.info("knowledge base open", { dir });
				return {};
			},
			"kb.spaces.ensure": ({ spaces }) => {
				opened().ensureSpaces(spaces);
				return {};
			},
			"kb.spaces": () => ({ spaces: opened().spaces() }),
			"kb.grants": ({ space }) => ({
				projects: opened()
					.grantees(space)
					.flatMap((principal) =>
						principal.startsWith(PROJECT)
							? [principal.slice(PROJECT.length)]
							: [],
					),
			}),
			"kb.grant": ({ space, project, granted }) => {
				opened().grant(`${PROJECT}${project}`, space, granted);
				return {};
			},
			"kb.space.update": ({ space, ...settings }) => {
				opened().updateSpace(space, settings);
				return {};
			},
			"kb.granted": ({ project }) => ({
				spaces: opened().granted(`${PROJECT}${project}`),
			}),
			"kb.documents": ({ space, offset, limit, ...filter }) =>
				opened().documents(space, filter, offset, limit),
			"kb.facets": ({ spaces }) => opened().facets(spaces),
			"kb.document": ({ id }) => opened().document(id),
			"kb.document.update": (patch) => {
				opened().updateDocument(patch);
				return {};
			},
			"kb.document.delete": ({ id }) => {
				opened().deleteDocument(id);
				return {};
			},
			"kb.document.retry": ({ id }) => {
				opened().retryDocument(id);
				return {};
			},
			"kb.ingest.files": async ({ space, paths }) => ({
				documents: await opened().ingestFiles(space, paths),
			}),
			"kb.ingest.bytes": ({ space, name, base64 }) => ({
				document: opened().ingestBytes(
					space,
					name,
					Buffer.from(base64, "base64"),
				),
			}),
			"kb.ingest.text": ({ space, title, text }) => ({
				document: opened().ingestText(space, title, text),
			}),
			"kb.facts": ({ status }) => ({ facts: opened().facts(status) }),
			"kb.fact.save": ({ id, fact }) => ({
				fact: opened().saveFact(id, fact),
			}),
			"kb.fact.propose": ({ fact, author }) => ({
				fact: opened().proposeFact(fact, author),
			}),
			"kb.fact.accept": ({ id }) => {
				opened().acceptFact(id);
				return {};
			},
			"kb.fact.delete": ({ id }) => {
				opened().deleteFact(id);
				return {};
			},
			"kb.facts.pinned": ({ spaces, project }) => ({
				facts: opened().pinnedFacts(spaces, project),
			}),
			"kb.search": (query) => opened().search(query),
			"kb.sources": () => ({ sources: opened().sources() }),
			"kb.source.add": async ({ path, space, mode }) => ({
				source: await opened().addSource(path, space, mode),
			}),
			"kb.source.remove": ({ id }) => {
				opened().removeSource(id);
				return {};
			},
			"kb.source.sync": async ({ id }) => {
				await opened().syncSource(id);
				return {};
			},
			"kb.activity": () => opened().activity(),
			"kb.models": () => ({ models: opened().models() }),
			"kb.model.download": ({ id }) => {
				opened().downloadModel(id);
				return {};
			},
			"kb.model.remove": async ({ id }) => {
				await opened().removeModel(id);
				return {};
			},
		},
		{ onError: (error) => log.error("kb request failed", errorData(error)) },
	);
	const log = createLogger((record) => server.emit("log", record), "kb");
	server.connect(port);
	port.onClose(() => {
		kb?.close();
		process.exit(0);
	});
};
