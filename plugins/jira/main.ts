import { jiraProtocol } from "@yaa/contracts/jira";
import type { PluginBackend } from "@yaa/plugin-api";
import { createJiraClient } from "./lib/jira-client.ts";

export { createJiraClient };

export const activate: PluginBackend["activate"] = ({
	connectors,
	secrets,
	storage,
}) => {
	const jira = createJiraClient({ secrets, storage });
	connectors.register("jira", {
		detect: jira.detect,
		authStatus: jira.authStatus,
		signIn: jira.signIn,
		signOut: jira.signOut,
		protocol: jiraProtocol,
		handlers: jira.handlers,
	});
};
