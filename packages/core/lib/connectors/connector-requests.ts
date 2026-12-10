import type { connectorRequests } from "@yaa/contracts/connector-protocol";
import type { CoreProtocol } from "@yaa/contracts/core-protocol";
import type { Caller, Handlers } from "@yaa/contracts/server";
import type { ConnectorsService } from "./connectors-service.ts";

export const createConnectorRequests = (
	connectors: ConnectorsService,
): Pick<Handlers<CoreProtocol, [Caller]>, keyof typeof connectorRequests> => ({
	"connectors.inspect": ({ connector }) => connectors.inspect(connector),
	"connectors.signIn": (params) => connectors.signIn(params),
	"connectors.signOut": (params) => connectors.signOut(params),
	"connectors.call": ({ connector, method, params }) =>
		connectors.rawCall(connector, method, params),
	"connectors.resolveSourceControl": async ({ project }) => ({
		match: await connectors.resolveSourceControl(project),
	}),
	"connectors.resolveIssueTracker": async ({ project }) => ({
		match: await connectors.resolveIssueTracker(project),
	}),
	"connectors.projectConfig": ({ project }) =>
		connectors.projectConfig(project),
	"connectors.setProjectConfig": ({ project, config }) => {
		connectors.setProjectConfig(project, config);
		return {};
	},
	"connectors.watch": (params, caller) =>
		connectors.cache.watch(params, caller),
	"connectors.unwatch": ({ subscriptionId }) => {
		connectors.cache.unwatch(subscriptionId);
		return {};
	},
	"connectors.refresh": async (params) => ({
		snapshot: await connectors.cache.refresh(params),
	}),
	"connectors.invalidate": (params) => {
		connectors.cache.invalidate(params);
		return {};
	},
});
