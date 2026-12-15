import type { CoreProtocol } from "@yaa/contracts/core-protocol";
import type { modelServerRequests } from "@yaa/contracts/model-servers";
import type { Handlers } from "@yaa/contracts/server";
import type { ModelServers } from "./model-servers.ts";

export const createModelServerRequests = (
	servers: ModelServers,
): Pick<Handlers<CoreProtocol>, keyof typeof modelServerRequests> => ({
	"servers.list": () => ({ servers: servers.list() }),
	"servers.check": ({ id }) => servers.check(id),
	"servers.probe": ({ url, key, id }) => servers.probe(url, key, id),
	"servers.save": ({ id, server }) => servers.save(id, server),
	"servers.remove": async ({ id }) => {
		await servers.remove(id);
		return {};
	},
});
