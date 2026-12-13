import { messagesProtocol } from "@yaa/contracts/messages";
import type { PluginBackend } from "@yaa/plugin-api";
import { createMicrosoft365 } from "./lib/client.ts";

export const activate: PluginBackend["activate"] = (context) => {
	const microsoft = createMicrosoft365(context);
	context.connectors.register("microsoft365", {
		detect: async () => ({ installed: true, version: "0.1.0" }),
		authStatus: microsoft.authStatus,
		signIn: microsoft.signIn,
		signOut: microsoft.signOut,
		protocol: messagesProtocol,
		handlers: microsoft.handlers,
	});
};
