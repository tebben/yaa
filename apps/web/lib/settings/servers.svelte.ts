import { errorMessage } from "@yaa/contracts/errors";
import type {
	ModelServer,
	ServerInput,
	ServerReport,
} from "@yaa/contracts/model-servers";
import { SvelteMap, SvelteSet } from "svelte/reactivity";
import type { CoreClient } from "../core-connection.ts";

// The model servers the user added, and what the last check of each found
// (docs/spec/05-agents-chat.md, Model servers).
export const createServers = (client: CoreClient) => {
	let listed = $state.raw<readonly ModelServer[]>([]);
	const reports = new SvelteMap<string, ServerReport>();
	const checking = new SvelteSet<string>();
	// The server whose form shows under its row, or "new" for one to add.
	let open = $state<string | undefined>(undefined);
	let selected = $state<string | undefined>(undefined);
	const read = () =>
		client.request("servers.list", {}).then(
			({ servers }) => {
				listed = servers;
				return servers;
			},
			// Settings reports an unreachable core.
			() => listed,
		);
	const loaded = read();
	client.subscribe("servers.changed", () => void read());

	const check = async (id: string) => {
		if (checking.has(id)) return;
		checking.add(id);
		try {
			reports.set(id, await client.request("servers.check", { id }));
		} catch (reason) {
			reports.set(id, {
				state: "offline",
				problem: errorMessage(reason),
				signIn: false,
			});
		} finally {
			checking.delete(id);
		}
	};

	return {
		get listed() {
			return listed;
		},
		report: (id: string) => reports.get(id),
		checking: (id: string) => checking.has(id),
		check,
		checkAll() {
			void loaded.then((servers) =>
				Promise.all(servers.map(({ id }) => check(id))),
			);
		},
		get open() {
			return open;
		},
		toggle(id: string) {
			open = open === id ? undefined : id;
		},
		get selected() {
			return selected;
		},
		set selected(id: string | undefined) {
			selected = id;
		},
		probe: (url: string, key: string | undefined, id: string | undefined) =>
			client.request("servers.probe", {
				url,
				...(key === undefined ? {} : { key }),
				...(id === undefined ? {} : { id }),
			}),
		async save(id: string | undefined, server: ServerInput) {
			const saved = await client.request("servers.save", {
				...(id === undefined ? {} : { id }),
				server,
			});
			listed = await read();
			void check(saved.id);
			return saved;
		},
		async remove(id: string) {
			await client.request("servers.remove", { id });
			reports.delete(id);
			listed = await read();
		},
	};
};

export type ServersController = ReturnType<typeof createServers>;
