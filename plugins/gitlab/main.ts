import { gitIssuesProtocol } from "@yaa/contracts/issue-tracker";
import { defineProtocol } from "@yaa/contracts/protocol";
import { sourceControlProtocol } from "@yaa/contracts/source-control";
import type { PluginBackend } from "@yaa/plugin-api";
import { createGlabClient } from "./lib/glab-client.ts";

const gitlabProtocol = defineProtocol({
	requests: {
		...sourceControlProtocol.requests,
		...gitIssuesProtocol.requests,
	},
	events: {},
});

export const activate: PluginBackend["activate"] = ({
	connectors,
	programs,
}) => {
	const glab = createGlabClient(programs);
	connectors.register("gitlab", {
		detect: glab.detect,
		authStatus: glab.authStatus,
		protocol: gitlabProtocol,
		handlers: glab.handlers,
	});
};
