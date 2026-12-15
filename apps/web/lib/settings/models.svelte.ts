import type { AgentsController } from "./agents.svelte.ts";
import { modelList, modelOptions } from "./model-options.ts";
import type { ServersController } from "./servers.svelte.ts";

// Every model a setting or a form picks from: the connected agents' and the
// model servers', checked anew when a picker shows, which takes seconds.
export const createModels = ({
	agents,
	servers,
}: {
	agents: AgentsController;
	servers: ServersController;
}) => {
	const list = $derived(
		modelList(
			agents.listed.map(({ id, title }) => ({
				id,
				title,
				report: agents.report(id),
			})),
			servers.listed.map((server) => ({
				server,
				report: servers.report(server.id),
			})),
		),
	);
	return {
		get list() {
			return list;
		},
		get checking() {
			return (
				agents.listed.some(({ id }) => agents.checking(id)) ||
				servers.listed.some(({ id }) => servers.checking(id))
			);
		},
		checkAll() {
			agents.checkAll();
			servers.checkAll();
		},
		// A picker's choices, with the chosen value listed where the list
		// lacks it.
		options: (chosen: unknown) => modelOptions(list, chosen, servers.listed),
	};
};

export type ModelsController = ReturnType<typeof createModels>;
