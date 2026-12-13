import { messagesProtocol } from "@yaa/contracts/messages";
import type { PluginBackend } from "@yaa/plugin-api";
import { createImap } from "./lib/client.ts";

export const activate: PluginBackend["activate"] = (context) => {
	const imap = createImap(context);
	context.connectors.register("imap", {
		detect: async () => ({ installed: true, version: "0.1.0" }),
		authStatus: imap.authStatus,
		signIn: imap.signIn,
		signOut: imap.signOut,
		protocol: messagesProtocol,
		handlers: imap.handlers,
	});
};
