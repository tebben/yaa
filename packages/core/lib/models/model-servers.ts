import { randomUUID } from "node:crypto";
import type {
	ModelServer,
	ServerInput,
	ServerReport,
} from "@yaa/contracts/model-servers";
import type {
	ModelServerStore,
	StoredServer,
} from "../storage/model-server-store.ts";
import type { Keyring } from "../storage/secret-store.ts";
import { completeChat, listModels } from "./openai-client.ts";
import { isLocalUrl, serverUrl } from "./server-address.ts";

type ModelServersOptions = {
	store: ModelServerStore;
	keyring: Pick<Keyring, "get" | "set" | "delete">;
	// The list changed.
	onChange(): void;
};

const account = (id: string) => `model-server/${id}`;

const shown = (server: StoredServer): ModelServer => ({
	...server,
	local: isLocalUrl(server.url),
});

// The OpenAI-compatible servers the user added: their models, and one-shots
// on them (docs/spec/05-agents-chat.md, Model servers). yaa keeps no model
// list: each check asks the server anew.
export const createModelServers = ({
	store,
	keyring,
	onChange,
}: ModelServersOptions) => {
	const find = (id: string) => {
		const found = store.all().find((server) => server.id === id);
		if (found === undefined) throw new Error(`No model server ${id}`);
		return found;
	};
	const keyOf = async (server: StoredServer) =>
		server.hasKey
			? ((await keyring.get(account(server.id))) ?? undefined)
			: undefined;

	return {
		list: (): ModelServer[] => store.all().map(shown),
		async check(id: string): Promise<ServerReport> {
			const server = find(id);
			return listModels({ url: server.url, key: await keyOf(server) });
		},
		// Asks an address for its models before it is saved, with the key
		// typed or else the kept one of the server being changed.
		async probe(
			typed: string,
			key: string | undefined,
			id: string | undefined,
		): Promise<{ url: string; local: boolean; report: ServerReport }> {
			const url = serverUrl(typed);
			const kept =
				key === undefined && id !== undefined
					? await keyOf(find(id))
					: undefined;
			return {
				url,
				local: isLocalUrl(url),
				report: await listModels({ url, key: key ?? kept }),
			};
		},
		async save(
			id: string | undefined,
			input: ServerInput,
		): Promise<ModelServer> {
			const before = id === undefined ? undefined : find(id);
			const next: StoredServer = {
				id: before?.id ?? randomUUID(),
				name: input.name,
				url: serverUrl(input.url),
				private: input.private,
				hasKey:
					input.key === undefined
						? (before?.hasKey ?? false)
						: input.key !== null,
			};
			if (input.key === null) await keyring.delete(account(next.id));
			else if (input.key !== undefined)
				await keyring.set(account(next.id), input.key);
			store.save(next);
			onChange();
			return shown(next);
		},
		async remove(id: string) {
			const server = find(id);
			if (server.hasKey) await keyring.delete(account(id));
			store.remove(id);
			onChange();
		},
		// Whether the server may read local-only knowledge spaces: one on this
		// computer, or one the user allows.
		mayReadPrivate(id: string): boolean {
			const server = store.all().find((found) => found.id === id);
			return server !== undefined && (server.private || isLocalUrl(server.url));
		},
		// A one-shot on one of the server's models, with PNGs (base64) as
		// images.
		async complete(
			id: string,
			model: string,
			prompt: string,
			images: readonly string[],
		): Promise<string> {
			const server = store.all().find((found) => found.id === id);
			if (server === undefined) {
				throw new Error("The model server is gone: pick another model");
			}
			return completeChat(
				{ url: server.url, key: await keyOf(server) },
				model,
				prompt,
				images,
			);
		},
	};
};

export type ModelServers = ReturnType<typeof createModelServers>;
