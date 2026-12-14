import {
	type KbPluginEvent,
	type KbRights,
	pluginPrincipal,
	pluginSpaceId,
} from "@yaa/contracts/kb";
import type { PluginCoreProtocol } from "@yaa/contracts/plugin-host-protocol";
import type { PluginManifest } from "@yaa/contracts/plugin-manifest";
import type { Handlers } from "@yaa/contracts/server";
import type { Knowledge } from "./knowledge.ts";

type KbRequest =
	| "kb.spaces"
	| "kb.search"
	| "kb.document"
	| "kb.ingest"
	| "kb.remember"
	| "kb.forget"
	| "kb.requestAccess"
	| "kb.watch";

// The knowledge base as plugins reach it (docs/spec/16-knowledge-base.md,
// Agents and plugins): the spaces a plugin declares it may write, and those
// the user let it use with the rights it asked for. Plugins have the user's
// permissions anyway, so this states what each may do rather than keeping
// it from more; it keeps a plugin to what the user agreed to.
export const createPluginKb = ({
	knowledge,
	manifests,
	send,
}: {
	knowledge: Knowledge;
	manifests(): readonly PluginManifest[];
	// Tells a plugin's backend what happened.
	send(plugin: string, event: KbPluginEvent): Promise<unknown>;
}) => {
	const kb = () => knowledge.client();
	// The plugins whose backends listen to the knowledge base.
	const watching = new Set<string>();

	// What the plugin may do where: write its own spaces, and use the others
	// it was granted.
	const access = async (plugin: string): Promise<Map<string, KbRights>> => {
		const own =
			manifests().find(({ id }) => id === plugin)?.contributes.kbSpaces ?? [];
		const { grants } = await kb().request("kb.granted", {
			principal: pluginPrincipal(plugin),
		});
		return new Map<string, KbRights>([
			...grants.flatMap(({ space, rights }): [string, KbRights][] =>
				rights === "propose" ? [] : [[space, rights]],
			),
			...own.map(({ name }): [string, KbRights] => [
				pluginSpaceId(plugin, name),
				"write",
			]),
		]);
	};

	const require = async (plugin: string, space: string, rights: KbRights) => {
		const held = (await access(plugin)).get(space);
		if (held === undefined || (rights === "write" && held !== "write")) {
			throw new Error(
				`Plugin ${plugin} may not ${rights === "write" ? "write to" : "read"} the space ${space}`,
			);
		}
	};

	const handlers: Pick<Handlers<PluginCoreProtocol>, KbRequest> = {
		"kb.spaces": async ({ plugin }) => {
			const [held, { spaces }] = await Promise.all([
				access(plugin),
				kb().request("kb.spaces", {}),
			]);
			return {
				spaces: spaces.flatMap(({ id, kind, name, privacy }) => {
					const rights = held.get(id);
					return rights === undefined
						? []
						: [{ id, kind, name, privacy, rights }];
				}),
			};
		},
		"kb.search": async ({ plugin, query }) => {
			const readable = [...(await access(plugin)).keys()];
			const asked = query.spaces ?? readable;
			for (const space of asked) await require(plugin, space, "read");
			return kb().request("kb.search", { ...query, spaces: asked });
		},
		"kb.document": async ({ plugin, id }) => {
			const content = await kb().request("kb.document", { id });
			await require(plugin, content.document.space, "read");
			return content;
		},
		"kb.ingest": async ({ plugin, space, item }) => {
			await require(plugin, space, "write");
			return item.type === "markdown"
				? kb().request("kb.ingest.text", {
						space,
						title: item.title,
						text: item.text,
					})
				: kb().request("kb.ingest.bytes", {
						space,
						name: item.name,
						base64: item.base64,
					});
		},
		"kb.remember": async ({ plugin, fact }) => {
			await require(plugin, fact.space, "write");
			return kb().request("kb.fact.add", {
				fact,
				author: `plugin ${plugin}`,
				status: "active",
			});
		},
		"kb.forget": async ({ plugin, what }) => {
			if (what.type === "document") {
				const { document } = await kb().request("kb.document", {
					id: what.id,
				});
				await require(plugin, document.space, "write");
				await kb().request("kb.documents.delete", {
					selection: { ids: [what.id] },
				});
				return {};
			}
			const { facts } = await kb().request("kb.facts", {});
			const fact = facts.find(({ id }) => id === what.id);
			if (fact === undefined) throw new Error(`No fact ${what.id}`);
			await require(plugin, fact.space, "write");
			await kb().request("kb.fact.delete", { id: what.id });
			return {};
		},
		"kb.requestAccess": async ({ plugin, spaces, rights, reason }) => {
			const held = await access(plugin);
			const has = (space: string) => {
				const rightsHeld = held.get(space);
				return rightsHeld === "write" || rightsHeld === rights;
			};
			const asked = spaces.filter((space) => !has(space));
			const answer =
				asked.length === 0
					? { granted: [], waiting: [], refused: [] }
					: await kb().request("kb.access.request", {
							plugin,
							spaces: asked,
							rights,
							reason,
						});
			return {
				...answer,
				granted: [...spaces.filter(has), ...answer.granted],
			};
		},
		"kb.watch": ({ plugin, watching: on }) => {
			if (on) watching.add(plugin);
			else watching.delete(plugin);
			return {};
		},
	};

	// Tells each plugin that watches and may read the space.
	const tell = async (space: string, event: KbPluginEvent) => {
		for (const plugin of watching) {
			if (!(await access(plugin)).has(space)) continue;
			await send(plugin, event);
		}
	};

	return {
		handlers,
		ingested: (event: {
			document: number;
			space: string;
			title: string;
			source: number | null;
		}) => tell(event.space, { type: "kb.document.ingested", ...event }),
		synced: (event: { source: number; space: string; queued: number }) =>
			tell(event.space, { type: "kb.source.synced", ...event }),
		async accessAnswered({
			plugin,
			space,
			rights,
			granted,
		}: {
			plugin: string;
			space: string;
			rights: KbRights;
			granted: boolean;
		}) {
			if (!watching.has(plugin)) return;
			await send(plugin, { type: "kb.access", space, rights, granted });
		},
		// The plugin host went, and with it every listener.
		reset() {
			watching.clear();
		},
	};
};

export type PluginKb = ReturnType<typeof createPluginKb>;
