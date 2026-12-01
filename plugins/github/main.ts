import { gitIssuesProtocol } from "@yaa/contracts/issue-tracker";
import { defineProtocol } from "@yaa/contracts/protocol";
import { sourceControlProtocol } from "@yaa/contracts/source-control";
import type { PluginBackend } from "@yaa/plugin-api";
import { createGhClient } from "./lib/gh-client.ts";

const githubProtocol = defineProtocol({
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
	const gh = createGhClient(programs);
	connectors.register("github", {
		detect: gh.detect,
		authStatus: gh.authStatus,
		protocol: githubProtocol,
		handlers: gh.handlers,
	});
};
